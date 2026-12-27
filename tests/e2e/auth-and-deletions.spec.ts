import { test, expect, loginAsTestUser } from "./fixtures/test";
import {
  createVerifiedUploadJob,
  SEED_JOB_ID,
  SEED_TICKET_ID,
  SEED_TICKET_USD_ID,
  SEED_UPLOAD_LINKED_ID,
} from "./fixtures/mock-api";

const VERIFIED_JOB_1 = "bbbb1111-1111-4111-8111-111111111111";
const VERIFIED_JOB_2 = "bbbb2222-2222-4222-8222-222222222222";

test("forgot-password navigates from /login, posts email + locale, shows generic confirmation, and handles errors", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.waitForURL("**/forgot-password");
  await expect(
    page.getByRole("heading", { name: "Reset your password" }),
  ).toBeVisible();

  await page.locator("input[name=email]").fill("owner@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();

  await expect(
    page
      .getByRole("status")
      .getByText(
        "If an account exists for that email, a password reset link is on its way. Check your inbox.",
      ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to sign in" }),
  ).toBeVisible();

  const forgotReq = mockApi.requests.find(
    (r) => r.method === "POST" && r.path === "/auth/forgot-password",
  );
  expect(forgotReq).toBeDefined();
  expect(forgotReq!.jsonBody()).toEqual({
    email: "owner@example.com",
    locale: "en",
  });

  // Backend 500 surfaces accessible offline alert
  mockApi.override("POST", "/auth/forgot-password", (_req, res) => {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Mail provider error" }));
  });
  await page.goto("/forgot-password");
  await page.locator("input[name=email]").fill("owner@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(
    page.getByRole("alert").getByText("Unable to reach the server. Try again."),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("reset-password handles missing/invalid tokens, short/mismatched passwords, and happy-path redirect", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  // 1. Missing token renders invalid-token state immediately
  await page.goto("/reset-password");
  await expect(
    page
      .getByRole("alert")
      .getByText(
        "This reset link is invalid or has expired. Request a new one.",
      ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Send reset link" }),
  ).toHaveAttribute("href", "/forgot-password");

  // 2. Short password (< 6 chars) rejected without hitting backend
  await page.goto("/reset-password?token=valid-reset-token");
  await page.locator("form").evaluate((el) => {
    (el as HTMLFormElement).noValidate = true;
  });
  await page.locator("input[name=password]").fill("12345");
  await page.locator("input[name=confirmPassword]").fill("12345");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page
      .getByRole("alert")
      .getByText("Password must be at least 6 characters."),
  ).toBeVisible();
  expect(
    mockApi.requests.filter((r) => r.path === "/auth/reset-password"),
  ).toHaveLength(0);

  // 3. Mismatched confirm password rejected without hitting backend
  await page.locator("input[name=password]").fill("strongpass1");
  await page.locator("input[name=confirmPassword]").fill("differentpass2");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page.getByRole("alert").getByText("Passwords do not match."),
  ).toBeVisible();
  expect(
    mockApi.requests.filter((r) => r.path === "/auth/reset-password"),
  ).toHaveLength(0);

  // 4. Invalid / expired token returns 400 -> invalid-token alert
  await page.goto("/reset-password?token=expired-token-xyz");
  await page.locator("input[name=password]").fill("newpassword123");
  await page.locator("input[name=confirmPassword]").fill("newpassword123");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page
      .getByRole("alert")
      .getByText(
        "This reset link is invalid or has expired. Request a new one.",
      ),
  ).toBeVisible();

  // 5. Valid token + matching passwords redirects to /login?reset=1 with confirmation
  await page.goto("/reset-password?token=valid-reset-token");
  await page.locator("input[name=password]").fill("newpassword123");
  await page.locator("input[name=confirmPassword]").fill("newpassword123");
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL("**/login?reset=1");
  await expect(
    page
      .getByRole("status")
      .getByText("Password updated. Sign in with your new password."),
  ).toBeVisible();

  const successReq = mockApi.requests.find(
    (r) =>
      r.method === "POST" &&
      r.path === "/auth/reset-password" &&
      r.jsonBody().token === "valid-reset-token",
  );
  expect(successReq).toBeDefined();
  expect(successReq!.jsonBody()).toEqual({
    token: "valid-reset-token",
    password: "newpassword123",
  });
  expect(consoleErrors).toEqual([]);
});

test("single document delete covers cancel, saved ticket + linked upload cleanup, remembered inbox URL, unsaved upload, and 500 error", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  await loginAsTestUser(page);

  // Remember filtered inbox URL before opening saved ticket
  await page.goto("/inbox?status=synced&sort=total_desc&limit=10");
  await page.locator(`tr[data-document="${SEED_TICKET_ID}"] a`).first().click();
  await page.waitForURL(`**/documents/${SEED_TICKET_ID}`);

  // 1. Cancel leaves document intact with no DELETE requests
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Confirm delete", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Delete", exact: true }),
  ).toBeVisible();
  expect(mockApi.requests.filter((r) => r.method === "DELETE")).toHaveLength(0);

  // 2. Failed delete (500) shows inline error without redirecting away
  mockApi.override("DELETE", `/tickets/${SEED_TICKET_ID}`, (_req, res) => {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "DB error" }));
  });
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await expect(
    page.getByRole("alert").getByText("Couldn’t delete. Please try again."),
  ).toBeVisible();
  expect(page.url()).toContain(`/documents/${SEED_TICKET_ID}`);
  // Clear expected 500 network console error before asserting clean paths
  consoleErrors.length = 0;

  // 3. Successful saved ticket delete cleans up linked upload and restores remembered inbox URL
  mockApi.override("DELETE", `/tickets/${SEED_TICKET_ID}`, (_req, res, state) => {
    state.tickets = state.tickets.filter((t) => t.id !== SEED_TICKET_ID);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ deleted: true, id: SEED_TICKET_ID }));
  });
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await page.waitForURL(/\/inbox\?.*status=synced.*sort=total_desc.*limit=10/);
  await expect(
    page.locator(`tr[data-document="${SEED_TICKET_ID}"]`),
  ).toHaveCount(0);

  expect(
    mockApi.requests.some(
      (r) => r.method === "DELETE" && r.path === `/tickets/${SEED_TICKET_ID}`,
    ),
  ).toBe(true);
  expect(
    mockApi.requests.some(
      (r) =>
        r.method === "DELETE" &&
        r.path === `/receipt-uploads/${SEED_UPLOAD_LINKED_ID}`,
    ),
  ).toBe(true);

  // 4. Deleting an unsaved upload calls DELETE /receipt-uploads/:id and removes it from /inbox
  await page.goto("/inbox");
  await page.locator(`tr[data-document="${SEED_JOB_ID}"]`).waitFor();
  await page.goto(`/documents/${SEED_JOB_ID}`);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await page.waitForURL(/\/inbox/);
  await expect(page.locator(`tr[data-document="${SEED_JOB_ID}"]`)).toHaveCount(
    0,
  );
  expect(
    mockApi.requests.some(
      (r) => r.method === "DELETE" && r.path === `/receipt-uploads/${SEED_JOB_ID}`,
    ),
  ).toBe(true);
  // Deleting while mounted invalidates the deleted document query before redirect (expected 404).
  expect(
    consoleErrors.filter((err) => !err.includes("404 (Not Found)")),
  ).toEqual([]);
});

test("bulk select, bulk delete (including partial failure), and bulk Save verified in /inbox", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs.unshift(
    createVerifiedUploadJob(VERIFIED_JOB_1, { supermarket: "Cloud Paper Co", total: "25.00", currency: "USD" }),
    createVerifiedUploadJob(VERIFIED_JOB_2, { supermarket: "Studio Ink LLC", total: "40.00", currency: "USD" }),
  );
  await loginAsTestUser(page);

  await page.locator(`tr[data-document="${VERIFIED_JOB_1}"]`).waitFor();
  await page.locator(`tr[data-document="${VERIFIED_JOB_2}"]`).waitFor();

  // 1. Select-all & clear selection toggle
  await page.getByLabel(/Select all visible documents/).click();
  await expect(page.getByText(/Selected · 5/)).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(page.getByText(/Selected ·/)).toHaveCount(0);

  // 2. Bulk Save verified on the 2 verified unfiled uploads
  await page.getByLabel("Select Cloud Paper Co").click();
  await page.getByLabel("Select Studio Ink LLC").click();
  await expect(page.getByText("Selected · 2")).toBeVisible();
  await page.getByRole("button", { name: "Save verified (2)" }).click();

  await expect(page.getByText(/Selected ·/)).toHaveCount(0);
  expect(
    mockApi.requests.some(
      (r) =>
        r.method === "POST" && r.path === `/receipt-uploads/${VERIFIED_JOB_1}/save`,
    ),
  ).toBe(true);
  expect(
    mockApi.requests.some(
      (r) =>
        r.method === "POST" && r.path === `/receipt-uploads/${VERIFIED_JOB_2}/save`,
    ),
  ).toBe(true);
  // Both uploads are now synced tickets in /inbox
  await expect(
    page
      .locator("tr[data-document]", { hasText: "Cloud Paper Co" })
      .getByText("LineWise"),
  ).toBeVisible();
  await expect(
    page
      .locator("tr[data-document]", { hasText: "Studio Ink LLC" })
      .getByText("LineWise"),
  ).toBeVisible();

  // 3. Bulk delete partial failure: one fails (500) while sibling succeeds
  mockApi.override("DELETE", `/tickets/${SEED_TICKET_USD_ID}`, (_req, res) => {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Locked" }));
  });
  await page.getByLabel("Select Mercado Norte").click();
  await page.getByLabel("Select Panaderia").click();
  await page.getByRole("button", { name: "Delete (2)" }).click();
  await page.getByRole("button", { name: "Confirm delete (2)" }).click();

  await expect(
    page
      .getByRole("alert")
      .getByText("Some documents could not be deleted. Retry to continue."),
  ).toBeVisible();
  // Succeeded ticket (Mercado Norte) is gone; failed ticket (Panaderia) remains
  await expect(
    page.locator(`tr[data-document="${SEED_TICKET_ID}"]`),
  ).toHaveCount(0);
  await expect(
    page.locator(`tr[data-document="${SEED_TICKET_USD_ID}"]`),
  ).toBeVisible();
  consoleErrors.length = 0;

  // 4. Clean bulk delete succeeds and clears selection
  mockApi.override(
    "DELETE",
    `/tickets/${SEED_TICKET_USD_ID}`,
    (_req, res, state) => {
      state.tickets = state.tickets.filter((t) => t.id !== SEED_TICKET_USD_ID);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ deleted: true, id: SEED_TICKET_USD_ID }));
    },
  );
  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByLabel("Select Panaderia").click();
  await page.getByLabel("Select Papelera").click();
  await page.getByRole("button", { name: "Delete (2)" }).click();
  await page.getByRole("button", { name: "Confirm delete (2)" }).click();

  await expect(page.getByText(/Selected ·/)).toHaveCount(0);
  await expect(
    page.locator(`tr[data-document="${SEED_TICKET_USD_ID}"]`),
  ).toHaveCount(0);
  await expect(page.locator(`tr[data-document="${SEED_JOB_ID}"]`)).toHaveCount(
    0,
  );
  // Deleting while mounted invalidates the deleted document query before redirect (expected 404).
  expect(
    consoleErrors.filter((err) => !err.includes("404 (Not Found)")),
  ).toEqual([]);
});

test("bilingual ES locale renders password reset and deletion copy cleanly", async ({
  page,
  consoleErrors,
}) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "ES", exact: true }).first().click();

  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
  await page.waitForURL("**/forgot-password");
  await expect(
    page.getByRole("heading", { name: "Restablece tu contraseña" }),
  ).toBeVisible();
  await page.locator("input[name=email]").fill("owner@example.com");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(
    page
      .getByRole("status")
      .getByText(
        "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña. Revisa tu bandeja.",
      ),
  ).toBeVisible();

  await page.goto("/reset-password?token=valid-reset-token");
  await expect(
    page.getByRole("heading", { name: "Elige una nueva contraseña" }),
  ).toBeVisible();
  await page.locator("input[name=password]").fill("clave123");
  await page.locator("input[name=confirmPassword]").fill("otraClave456");
  await page.getByRole("button", { name: "Actualizar contraseña" }).click();
  await expect(
    page.getByRole("alert").getByText("Las contraseñas no coinciden."),
  ).toBeVisible();

  await loginAsTestUser(page);
  await page.getByLabel("Seleccionar Mercado Norte").click();
  await page.getByRole("button", { name: "Eliminar (1)" }).click();
  await expect(
    page.getByRole("button", { name: "Confirmar eliminación (1)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();

  await page.goto(`/documents/${SEED_TICKET_ID}`);
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Confirmar eliminación", exact: true }),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
