import { test, expect, loginAsTestUser } from "./fixtures/test";
import {
  createChunkedCompareTicket,
  createImputedTotalJob,
  createMismatchTicket,
  createNegativeTotalTicket,
  createRegionalTaxTicket,
  createRowMismatchTicket,
} from "./fixtures/mock-api";

const MISMATCH_ID = "aaaa1111-1111-4111-8111-111111111111";
const IMPUTED_JOB_ID = "aaaa2222-2222-4222-8222-222222222222";
const NEGATIVE_ID = "aaaa3333-3333-4333-8333-333333333333";
const ROW_MISMATCH_ID = "aaaa4444-4444-4444-8444-444444444444";
const REGIONAL_TAX_ID = "aaaa5555-5555-4555-8555-555555555555";
const CHUNKED_COMPARE_ID = "aaaa6666-6666-4666-8666-666666666666";

test("math mismatch opens editor with error badge, review banner, and blocks save without fix or override", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createMismatchTicket(MISMATCH_ID));
  await loginAsTestUser(page);
  await page.goto(`/documents/${MISMATCH_ID}`);

  await expect(page.getByRole("heading", { name: "Edit receipt" })).toBeVisible();
  await expect(
    page.getByRole("alert").getByText("Totals do not match on this receipt"),
  ).toBeVisible();
  await expect(page.getByText("Math Mismatch").first()).toBeVisible();
  await expect(page.locator("main").getByText("Math Verified")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(consoleErrors).toEqual([]);
});

test("imputed and negative totals are never marked Math Verified (#84/#85)", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.jobs.unshift(createImputedTotalJob(IMPUTED_JOB_ID));
  mockApi.state.tickets.unshift(createNegativeTotalTicket(NEGATIVE_ID));
  await loginAsTestUser(page);

  // 1. Imputed total upload
  await page.goto(`/documents/${IMPUTED_JOB_ID}`);
  await expect(page.getByRole("heading", { name: "Edit receipt" })).toBeVisible();
  await expect(page.getByText("AI-Imputed").first()).toBeVisible();
  await expect(
    page.getByText(
      "One or more values were missing from extraction and need confirmation.",
    ),
  ).toBeVisible();
  await expect(page.locator("main").getByText("Math Verified")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();

  // 2. Negative total ticket
  await page.goto(`/documents/${NEGATIVE_ID}`);
  await expect(page.getByRole("heading", { name: "Edit receipt" })).toBeVisible();
  await expect(page.getByText("Math Mismatch").first()).toBeVisible();
  await expect(page.locator("main").getByText("Math Verified")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(consoleErrors).toEqual([]);
});

test("row-level math mismatch displays Expected total and Fix row resolves it", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createRowMismatchTicket(ROW_MISMATCH_ID));
  await loginAsTestUser(page);
  await page.goto(`/documents/${ROW_MISMATCH_ID}`);

  await expect(page.getByRole("heading", { name: "Edit receipt" })).toBeVisible();
  await expect(page.getByText(/Expected:/)).toBeVisible();
  await expect(page.getByText(/USD \$30,00/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();

  await page.getByRole("button", { name: "Fix row" }).click();

  await expect(page.getByText(/Expected:/)).toHaveCount(0);
  await expect(page.locator("main").getByText("Math Verified").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
  expect(consoleErrors).toEqual([]);
});

test("manual override persists math_override audit metadata and survives reload", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createMismatchTicket(MISMATCH_ID));
  await loginAsTestUser(page);
  await page.goto(`/documents/${MISMATCH_ID}`);

  await page.getByRole("button", { name: "Mark Verified (Override)" }).click();
  await expect(page.getByText("Override reason")).toBeVisible();
  await page.getByRole("button", { name: "Tip", exact: true }).click();
  await page
    .getByPlaceholder("Optional audit note…")
    .fill("Waiter tip included on card slip");
  await expect(page.getByText("Override Accepted").first()).toBeVisible();

  const patchPromise = page.waitForResponse(
    (r) =>
      r.url().includes(`/api/tickets/${MISMATCH_ID}`) &&
      r.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await patchPromise).status()).toBe(200);

  const patchReq = mockApi.requests.find(
    (r) => r.method === "PATCH" && r.path === `/tickets/${MISMATCH_ID}`,
  );
  expect(patchReq).toBeDefined();
  const payload = patchReq!.jsonBody();
  expect(payload.math_override).toMatchObject({
    reason: "Tip",
    note: "Waiter tip included on card slip",
    delta_accepted: 10,
  });

  // Summary view displays Override Accepted badge and audit note
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await expect(page.getByText("Override Accepted").first()).toBeVisible();
  await expect(page.getByText(/Override accepted/)).toBeVisible();
  await expect(page.locator("article").getByText(/Waiter tip included on card slip/)).toBeVisible();

  // Persists across reload
  await page.reload();
  await expect(page.getByText("Override Accepted").first()).toBeVisible();
  await expect(page.locator("article").getByText(/Waiter tip included on card slip/)).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("regional Taxes & Percepciones drawer displays existing lines and persists added tax_lines", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createRegionalTaxTicket(REGIONAL_TAX_ID));
  await loginAsTestUser(page);
  await page.goto(`/documents/${REGIONAL_TAX_ID}`);

  // Summary displays existing tax_lines drawer
  await expect(page.getByText("Regional Taxes & Percepciones")).toBeVisible();
  await expect(page.getByText(/IVA 21% \(21%\) · 1105/)).toBeVisible();
  await expect(
    page.getByText(/Percepción IIBB CABA \(3%\) · 1108/),
  ).toBeVisible();

  // Edit and add a new perception preset line
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "+ Percepción IIBB PBA" }).click();

  const newAmountInput = page.locator("#tax-line-amount-2");
  await newAmountInput.click();
  await newAmountInput.fill("2");
  await newAmountInput.blur();

  // Recalculate grand total from lines + updated taxes/perceptions (100 + 21 + 5 = 126)
  await page.getByRole("button", { name: /Recalculate Total from Lines/ }).click();

  const patchPromise = page.waitForResponse(
    (r) =>
      r.url().includes(`/api/tickets/${REGIONAL_TAX_ID}`) &&
      r.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await patchPromise).status()).toBe(200);

  const patchReq = mockApi.requests.find(
    (r) => r.method === "PATCH" && r.path === `/tickets/${REGIONAL_TAX_ID}`,
  );
  expect(patchReq).toBeDefined();
  const payload = patchReq!.jsonBody();
  expect(payload.taxes).toBe(21);
  expect(payload.perceptions).toBe(5);
  expect(payload.total_amount).toBe(126);
  expect(Array.isArray(payload.tax_lines)).toBe(true);
  expect((payload.tax_lines as Array<{ label: string }>).map((l) => l.label)).toContain(
    "Percepción IIBB PBA",
  );

  // Persists across reload
  await page.reload();
  await expect(page.locator("article").getByText(/Percepción IIBB PBA/)).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("chunk provenance tags and original_extraction side-by-side comparison highlight changes", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createChunkedCompareTicket(CHUNKED_COMPARE_ID));
  await loginAsTestUser(page);
  await page.goto(`/documents/${CHUNKED_COMPARE_ID}`);

  await expect(
    page.getByText(/3 chunks · 2 boundary duplicates merged/),
  ).toBeVisible();
  await expect(page.getByText("p.1–2", { exact: true })).toBeVisible();
  await expect(page.getByText("p.3", { exact: true })).toBeVisible();

  // Toggle side-by-side original_extraction diff
  await page.getByRole("button", { name: "Compare receipts" }).click();
  await expect(page.getByText("This receipt", { exact: true })).toBeVisible();
  await expect(page.getByText("Earlier receipt", { exact: true })).toBeVisible();

  const currentVendor = page.getByRole("heading", {
    name: "Mayorista Andes Edited",
  });
  const originalVendor = page.getByRole("heading", {
    name: "Mayorista Andes Raw",
  });
  await expect(currentVendor).toBeVisible();
  await expect(originalVendor).toBeVisible();
  await expect(currentVendor).toHaveClass(/status-warning-bg/);
  await expect(originalVendor).toHaveClass(/status-warning-bg/);

  // Changed category is highlighted on both sides
  await expect(page.getByText("Office Pantry", { exact: true })).toHaveClass(
    /status-warning-bg/,
  );
  await expect(page.getByText("Uncategorized", { exact: true })).toHaveClass(
    /status-warning-bg/,
  );
  expect(consoleErrors).toEqual([]);
});

test("bilingual ES locale renders reconciliation badges, banners, override fields, and tax drawer labels", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.tickets.unshift(createMismatchTicket(MISMATCH_ID));
  mockApi.state.tickets.unshift(createRegionalTaxTicket(REGIONAL_TAX_ID));
  await loginAsTestUser(page);

  await page.getByRole("button", { name: "ES", exact: true }).first().click();

  await page.goto(`/documents/${MISMATCH_ID}`);
  await expect(
    page.getByText("Los importes de este recibo no coinciden"),
  ).toBeVisible();
  await expect(page.getByText("El cálculo no coincide").first()).toBeVisible();

  await page
    .getByRole("button", { name: "Marcar verificado (Aceptar)" })
    .click();
  await expect(page.getByText("Motivo de aceptación")).toBeVisible();
  await expect(page.getByRole("button", { name: "Propina", exact: true })).toBeVisible();
  await expect(page.getByText("Diferencia aceptada").first()).toBeVisible();

  await page.goto(`/documents/${REGIONAL_TAX_ID}`);
  await expect(
    page.getByText("Impuestos regionales y Percepciones"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Añadir impuesto / percepción" }),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
