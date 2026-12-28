import { test, expect, loginAsTestUser } from "./fixtures/test";
import {
  createPendingDuplicateJob,
  createVerifiedUploadJob,
  SEED_TICKET_ID,
} from "./fixtures/mock-api";

const DUP_PROCESSING_ID = "dddd1111-1111-4111-8111-111111111111";
const DUP_WORKBENCH_ID = "dddd2222-2222-4222-8222-222222222222";
const OLD_UNFILED_ID = "dddd3333-3333-4333-8333-333333333333";
const RESOLVED_ID = "dddd4444-4444-4444-8444-444444444444";

test("unauthenticated resolve-duplicate proxy returns 401", async ({
  request,
}) => {
  const res = await request.post(
    `/api/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
    { data: { action: "keep_both" } },
  );
  expect(res.status()).toBe(401);
});

test("renders DuplicateResolutionBanner in PROCESSING and Workbench states with match link, and hides when resolved", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createVerifiedUploadJob(OLD_UNFILED_ID, {
      supermarket: "Old Unfiled Cafe",
      total: "44.95",
      currency: "MXN",
    }),
    createPendingDuplicateJob(DUP_PROCESSING_ID, {
      status: "awaiting_parser",
      duplicateOfUploadId: OLD_UNFILED_ID,
      duplicateReason: "exact_hash",
    }),
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Mercado Norte Copy",
      duplicateOfTicketId: SEED_TICKET_ID,
      duplicateReason: "composite_key",
    }),
    createPendingDuplicateJob(RESOLVED_ID, {
      status: "saved",
      supermarket: "Already Kept Receipt",
      duplicateOfTicketId: SEED_TICKET_ID,
      duplicateResolution: "kept_both",
    }),
  ];

  await loginAsTestUser(page);

  // 1. PROCESSING state shows pending banner + link to matched unfiled upload
  await page.goto(`/documents/${DUP_PROCESSING_ID}`);
  const processingBanner = page.getByRole("alert").filter({
    hasText: "Possible duplicate detected",
  });
  await expect(processingBanner).toBeVisible();
  const matchLink = processingBanner.getByRole("link", {
    name: "View matched receipt",
  });
  await expect(matchLink).toHaveAttribute("href", `/documents/${OLD_UNFILED_ID}`);
  await matchLink.click();
  await page.waitForURL(`**/documents/${OLD_UNFILED_ID}`);
  await expect(
    page.getByRole("heading", { name: "Old Unfiled Cafe" }),
  ).toBeVisible();

  // 2. Workbench state shows pending banner + link to matched saved ticket
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);
  const workbenchBanner = page.getByRole("alert").filter({
    hasText: "Possible duplicate detected",
  });
  await expect(workbenchBanner).toBeVisible();
  await expect(
    workbenchBanner.getByRole("link", { name: "View matched receipt" }),
  ).toHaveAttribute("href", `/documents/${SEED_TICKET_ID}`);
  await expect(
    workbenchBanner.getByRole("button", { name: "Keep both" }),
  ).toBeVisible();
  await expect(
    workbenchBanner.getByRole("button", { name: "Replace existing" }),
  ).toBeVisible();
  await expect(
    workbenchBanner.getByRole("button", { name: "Discard" }),
  ).toBeVisible();

  // 3. Resolved duplicate does not render banner
  await page.goto(`/documents/${RESOLVED_ID}`);
  await expect(
    page.getByRole("heading", { name: "Already Kept Receipt" }),
  ).toBeVisible();
  await expect(page.getByText("Possible duplicate detected")).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});

test("keep_both clears banner and keeps document visible in /inbox", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Mercado Norte Second Copy",
      duplicateOfTicketId: SEED_TICKET_ID,
    }),
  ];

  await loginAsTestUser(page);
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

  const resolvePromise = page.waitForResponse(
    (r) =>
      r.url().includes(`/api/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`) &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Keep both" }).click();
  expect((await resolvePromise).status()).toBe(200);

  const req = mockApi.requests.find(
    (r) =>
      r.method === "POST" &&
      r.path === `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
  );
  expect(req).toBeDefined();
  expect(req!.jsonBody()).toEqual({ action: "keep_both" });

  await expect(page.getByText("Possible duplicate detected")).toHaveCount(0);

  await page.goto("/inbox");
  await expect(
    page.locator(`tr[data-document="${DUP_WORKBENCH_ID}"]`),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("replace supersedes an unfiled upload target and removes it from /inbox", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createVerifiedUploadJob(OLD_UNFILED_ID, {
      supermarket: "Blurry Draft",
      total: "44.95",
      currency: "MXN",
    }),
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Sharp Replacement Draft",
      duplicateOfUploadId: OLD_UNFILED_ID,
    }),
  ];

  await loginAsTestUser(page);
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

  const resolvePromise = page.waitForResponse(
    (r) =>
      r.url().includes(`/api/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`) &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Replace existing" }).click();
  expect((await resolvePromise).status()).toBe(200);

  const req = mockApi.requests.find(
    (r) =>
      r.method === "POST" &&
      r.path === `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
  );
  expect(req!.jsonBody()).toEqual({ action: "replace" });

  // Stays on incoming document, banner clears
  expect(page.url()).toContain(`/documents/${DUP_WORKBENCH_ID}`);
  await expect(page.getByText("Possible duplicate detected")).toHaveCount(0);

  // Superseded unfiled upload is gone from /inbox while incoming remains
  await page.goto("/inbox");
  await expect(page.locator(`tr[data-document="${OLD_UNFILED_ID}"]`)).toHaveCount(
    0,
  );
  await expect(
    page.locator(`tr[data-document="${DUP_WORKBENCH_ID}"]`),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("replace updates a saved ticket target and redirects to the canonical ticket", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Mercado Norte Replaced",
      total: "52.00",
      currency: "MXN",
      duplicateOfTicketId: SEED_TICKET_ID,
    }),
  ];

  await loginAsTestUser(page);
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

  await page.getByRole("button", { name: "Replace existing" }).click();
  await page.waitForURL(`**/documents/${SEED_TICKET_ID}`);

  const req = mockApi.requests.find(
    (r) =>
      r.method === "POST" &&
      r.path === `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
  );
  expect(req!.jsonBody()).toEqual({ action: "replace" });

  await expect(
    page.getByRole("heading", { name: "Mercado Norte Replaced" }),
  ).toBeVisible();
  await expect(page.getByText("Possible duplicate detected")).toHaveCount(0);

  // Persists across reload and duplicate upload no longer appears unfiled in /inbox
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Mercado Norte Replaced" }),
  ).toBeVisible();
  await page.goto("/inbox");
  await expect(
    page.locator(`tr[data-document="${DUP_WORKBENCH_ID}"]`),
  ).toHaveCount(0);
  await expect(
    page.locator(`tr[data-document="${SEED_TICKET_ID}"]`),
  ).toContainText("Mercado Norte Replaced");
  expect(consoleErrors).toEqual([]);
});

test("discard hides the duplicate upload from /inbox even after reload", async ({
  page,
  mockApi,
  consoleErrors,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Unwanted Duplicate",
      duplicateOfTicketId: SEED_TICKET_ID,
    }),
  ];

  await loginAsTestUser(page);
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

  await page.getByRole("button", { name: "Discard" }).click();
  await page.waitForURL("**/inbox");

  const req = mockApi.requests.find(
    (r) =>
      r.method === "POST" &&
      r.path === `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
  );
  expect(req!.jsonBody()).toEqual({ action: "discard" });

  await expect(
    page.locator(`tr[data-document="${DUP_WORKBENCH_ID}"]`),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.locator(`tr[data-document="${DUP_WORKBENCH_ID}"]`),
  ).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});

test("surfaces inline error alert on 409 and 500 without clearing pending banner", async ({
  page,
  mockApi,
}) => {
  mockApi.state.repeatSeedJobInList = false;
  mockApi.state.jobs = [
    createPendingDuplicateJob(DUP_WORKBENCH_ID, {
      status: "saved",
      supermarket: "Conflict Receipt",
      duplicateOfTicketId: SEED_TICKET_ID,
    }),
  ];

  await loginAsTestUser(page);
  await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

  // 1. 409 Conflict
  mockApi.override(
    "POST",
    `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
    (_req, res) => {
      res.writeHead(409, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Conflict: parsing incomplete" }));
    },
  );
  await page.getByRole("button", { name: "Replace existing" }).click();
  const banner = page.getByRole("alert").filter({
    hasText: "Possible duplicate detected",
  });
  await expect(
    banner.getByText("Could not resolve duplicate. Try again."),
  ).toBeVisible();
  await expect(banner.getByRole("button", { name: "Keep both" })).toBeVisible();

  // 2. 500 Internal Server Error
  mockApi.override(
    "POST",
    `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
    (_req, res) => {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Internal error" }));
    },
  );
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(
    banner.getByText("Could not resolve duplicate. Try again."),
  ).toBeVisible();
  expect(page.url()).toContain(`/documents/${DUP_WORKBENCH_ID}`);
});

for (const [lang, width, height] of [
  ["en", 1366, 900],
  ["es", 390, 850],
] as const) {
  test(`duplicate banner copy & layout hold with zero overflow (${lang} ${width}x${height})`, async ({
    page,
    mockApi,
  }) => {
    mockApi.state.repeatSeedJobInList = false;
    mockApi.state.jobs = [
      createPendingDuplicateJob(DUP_WORKBENCH_ID, {
        status: "saved",
        supermarket: "Mercado Norte Copy",
        duplicateOfTicketId: SEED_TICKET_ID,
      }),
    ];
    mockApi.override(
      "POST",
      `/receipt-uploads/${DUP_WORKBENCH_ID}/resolve-duplicate`,
      (_req, res) => {
        res.writeHead(409, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Conflict" }));
      },
    );

    await loginAsTestUser(page);
    await page.setViewportSize({ width, height });
    await page.evaluate(
      (l) => localStorage.setItem("linewise.lang", l),
      lang,
    );
    await page.goto(`/documents/${DUP_WORKBENCH_ID}`);

    if (lang === "en") {
      await expect(page.getByText("Possible duplicate detected")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Keep both" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Replace existing" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
      await page.getByRole("button", { name: "Discard" }).click();
      await expect(
        page.getByText("Could not resolve duplicate. Try again."),
      ).toBeVisible();
    } else {
      await expect(page.getByText("Posible duplicado detectado")).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Ver recibo coincidente" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Conservar ambos" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Reemplazar existente" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Descartar" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Descartar" }).click();
      await expect(
        page.getByText(
          "No se pudo resolver el duplicado. Inténtalo de nuevo.",
        ),
      ).toBeVisible();
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
