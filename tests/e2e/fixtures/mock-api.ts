import http from "node:http";

const LOOPBACK_HOST = "127.0.0.1";
export const MOCK_API_PORT = Number(process.env.E2E_API_PORT || 43171);
export const MOCK_API_URL = `http://${LOOPBACK_HOST}:${MOCK_API_PORT}`;
export const DEFAULT_SESSION_TOKEN = "test-session";

export const SEED_TICKET_ID = "11111111-1111-4111-8111-111111111111";
export const SEED_UPLOAD_LINKED_ID = "22222222-2222-4222-8222-222222222222";
export const SEED_JOB_ID = "33333333-3333-4333-8333-333333333333";
export const SEED_TICKET_USD_ID = "44444444-4444-4444-8444-444444444444";

export const SAMPLE_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2/4AAAAASUVORK5CYII=",
  "base64",
);

export interface MockItemChunkProvenance {
  chunk_indices: number[];
  page_numbers?: number[];
  deduplicated?: boolean;
}

export interface MockTaxBreakdownLine {
  label: string;
  category: "tax" | "perception";
  rate?: number | null;
  amount: number;
  gl_account?: string | null;
}

export interface MockTicket {
  id: string;
  supermarket: string;
  date: string;
  total_amount: number;
  currency: string;
  og_ticket_url: string;
  address: string;
  payment_method: string;
  category?: string;
  tax_id?: string;
  taxes?: number;
  perceptions?: number;
  review_status?: string;
  revision?: number;
  receipt_upload_id?: string | null;
  provenance?: Record<string, unknown>;
  review_decisions?: Record<string, unknown>;
  original_extraction?: Record<string, unknown> | null;
  discount: {
    desc_items: Array<{ desc_name: string; desc_amount: number }>;
    desc_total: number;
  };
  ticket_items: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
    chunk_provenance?: MockItemChunkProvenance;
  }>;
}

export interface MockReceiptJob {
  id: string;
  source_channel?: "upload" | "gmail" | "inbound_email";
  status: "uploading" | "awaiting_parser" | "processing" | "saved" | "failed";
  content_type?: string;
  parse_error?: string | null;
  ticket_id?: string | null;
  duplicate_of_upload_id?: string | null;
  duplicate_of_ticket_id?: string | null;
  duplicate_reason?: string | null;
  duplicate_distance?: number | null;
  duplicate_resolution?: string | null;
  parse_result: {
    tickets: Array<{
      supermarket: string | null;
      address?: string | null;
      date: string | null;
      payment_method?: string | null;
      total_amount: string | null;
      currency?: string | null;
      tax_id?: string | null;
      category?: string | null;
    }>;
    items: Array<{
      name: string | null;
      quantity: string | null;
      price: string | null;
      total: string | null;
      chunk_provenance?: MockItemChunkProvenance;
    }>;
    adjustments: Array<{ name: string | null; total: string | null }>;
    [key: string]: unknown;
  } | null;
}

export interface MockVendorRule {
  id: string;
  match_tax_id: string | null;
  match_vendor_normalized: string | null;
  canonical_vendor_name: string | null;
  default_category: string | null;
  default_gl_account: string | null;
  default_tax_code: string | null;
  field_overrides: Record<string, unknown>;
  auto_approve: boolean;
  retroactive: boolean;
  hit_count: number;
  is_active: boolean;
  updated_tickets: number;
}

export interface MockSchema {
  id: string;
  user_email: string;
  scope_type: string;
  scope_id: string | null;
  name: string;
  version: number;
  json_schema: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MockInboundEmailConfig {
  id: string;
  address: string;
  local_part: string;
  domain: string;
  allow_any_sender: boolean;
  allowed_senders: string[];
  is_active: boolean;
}

export interface MockApiState {
  tickets: MockTicket[];
  inboundEmailConfig: MockInboundEmailConfig;
  inboundEmailLogs: Array<Record<string, unknown>>;
  jobs: MockReceiptJob[];
  vendorRules: MockVendorRule[];
  schemas: MockSchema[];
  validResetTokens: string[];
  linkedUploadDeleted: boolean;
  repeatSeedJobInList: boolean;
  sessionToken: string;
}

export interface RecordedRequest {
  method: string;
  path: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  rawBody: string;
  jsonBody: () => Record<string, unknown>;
}

export type MockRouteHandler = (
  req: RecordedRequest,
  res: http.ServerResponse,
  state: MockApiState,
) => void | Promise<void>;

interface RouteOverride {
  method: string;
  match: string | RegExp;
  handler: MockRouteHandler;
}

export function createMismatchTicket(id: string): MockTicket {
  return {
    id,
    supermarket: "Bistro Delta",
    date: "2026-12-15 19:40:00",
    total_amount: 120,
    currency: "USD",
    og_ticket_url: "",
    address: "Av. Corrientes 800",
    payment_method: "Visa",
    category: "Meals",
    tax_id: "123456789",
    taxes: 10,
    perceptions: 0,
    review_status: "needs_review",
    revision: 1,
    discount: { desc_items: [], desc_total: 0 },
    ticket_items: [
      { name: "Pasta", quantity: 2, price: 35, total: 70 },
      { name: "Sparkling Water", quantity: 2, price: 15, total: 30 },
    ],
  };
}

export function createImputedTotalJob(id: string): MockReceiptJob {
  return {
    id,
    status: "saved",
    parse_result: {
      tickets: [
        {
          supermarket: "Kiosco Sol",
          date: "2026-12-16",
          total_amount: null,
          currency: "ARS",
          tax_id: "30548083156",
          category: "Office Supplies",
        },
      ],
      items: [
        { name: "Notebook", quantity: "2", price: "25", total: "50" },
      ],
      adjustments: [],
    },
  };
}

export function createNegativeTotalTicket(id: string): MockTicket {
  return {
    id,
    supermarket: "Credit Memo Store",
    date: "2026-12-16 09:00:00",
    total_amount: -25,
    currency: "USD",
    og_ticket_url: "",
    address: "Main St",
    payment_method: "Refund",
    category: "Refunds",
    tax_id: "123456789",
    taxes: 0,
    perceptions: 0,
    review_status: "verified",
    revision: 1,
    discount: { desc_items: [], desc_total: 0 },
    ticket_items: [
      { name: "Returned Cable", quantity: 1, price: -25, total: -25 },
    ],
  };
}

export function createRowMismatchTicket(id: string): MockTicket {
  return {
    id,
    supermarket: "Ferreteria Central",
    date: "2026-12-17 10:15:00",
    total_amount: 30,
    currency: "USD",
    og_ticket_url: "",
    address: "Calle 10",
    payment_method: "Debit",
    category: "Maintenance",
    tax_id: "123456789",
    taxes: 0,
    perceptions: 0,
    review_status: "needs_review",
    revision: 1,
    discount: { desc_items: [], desc_total: 0 },
    ticket_items: [
      { name: "Steel Bolts", quantity: 2, price: 15, total: 25 },
    ],
  };
}

export function createRegionalTaxTicket(id: string): MockTicket {
  const taxLines: MockTaxBreakdownLine[] = [
    {
      label: "IVA 21%",
      category: "tax",
      rate: 21,
      amount: 21,
      gl_account: "1105",
    },
    {
      label: "Percepción IIBB CABA",
      category: "perception",
      rate: 3,
      amount: 3,
      gl_account: "1108",
    },
  ];
  return {
    id,
    supermarket: "Distribuidora Rio",
    date: "2026-12-18 14:00:00",
    total_amount: 124,
    currency: "ARS",
    og_ticket_url: "",
    address: "Av. Santa Fe 1200",
    payment_method: "Transfer",
    category: "Inventory",
    tax_id: "30548083156",
    taxes: 21,
    perceptions: 3,
    review_status: "verified",
    revision: 1,
    provenance: {
      tax_lines: taxLines,
    },
    discount: { desc_items: [], desc_total: 0 },
    ticket_items: [
      { name: "Paper Ream Box", quantity: 1, price: 100, total: 100 },
    ],
  };
}

export function createChunkedCompareTicket(id: string): MockTicket {
  return {
    id,
    supermarket: "Mayorista Andes Edited",
    date: "2026-12-19 16:00:00",
    total_amount: 85,
    currency: "USD",
    og_ticket_url: "",
    address: "Av. Libertador 500",
    payment_method: "Corporate Card",
    category: "Office Pantry",
    tax_id: "123456789",
    taxes: 0,
    perceptions: 0,
    review_status: "verified",
    revision: 2,
    provenance: {
      chunk_summary: {
        chunk_count: 3,
        boundary_duplicates_removed: 2,
        strategy: "page_chunks",
      },
    },
    original_extraction: {
      page_count: 3,
      chunk_summary: {
        chunk_count: 3,
        boundary_duplicates_removed: 2,
        strategy: "page_chunks",
      },
      tickets: [
        {
          supermarket: "Mayorista Andes Raw",
          date: "2026-12-12 09:00:00",
          total_amount: "80.00",
          currency: "USD",
          tax_id: "123456789",
          category: "Uncategorized",
        },
      ],
      items: [
        {
          name: "Coffee Beans 1kg",
          quantity: "1",
          price: "50",
          total: "50",
          chunk_provenance: { chunk_indices: [0], page_numbers: [1, 2] },
        },
        {
          name: "Almond Milk Pack",
          quantity: "1",
          price: "30",
          total: "30",
          chunk_provenance: { chunk_indices: [2], page_numbers: [3] },
        },
      ],
      adjustments: [],
    },
    discount: { desc_items: [], desc_total: 0 },
    ticket_items: [
      {
        name: "Coffee Beans 1kg",
        quantity: 1,
        price: 55,
        total: 55,
        chunk_provenance: { chunk_indices: [0], page_numbers: [1, 2] },
      },
      {
        name: "Almond Milk Pack",
        quantity: 1,
        price: 30,
        total: 30,
        chunk_provenance: { chunk_indices: [2], page_numbers: [3] },
      },
    ],
  };
}

export function createVerifiedUploadJob(
  id: string,
  overrides?: {
    supermarket?: string;
    total?: string;
    date?: string;
    currency?: string;
  },
): MockReceiptJob {
  const total = overrides?.total ?? "40.00";
  return {
    id,
    status: "saved",
    parse_result: {
      tickets: [
        {
          supermarket: overrides?.supermarket ?? "Libreria Norte",
          date: overrides?.date ?? "2026-12-20",
          total_amount: total,
          currency: overrides?.currency ?? "USD",
          tax_id: "123456789",
          category: "Office Supplies",
        },
      ],
      items: [
        {
          name: "Verified Item",
          quantity: "1",
          price: total,
          total,
        },
      ],
      adjustments: [],
    },
  };
}

export function createPendingDuplicateJob(
  id: string,
  options: {
    status?: "awaiting_parser" | "saved";
    supermarket?: string;
    total?: string;
    currency?: string;
    duplicateOfUploadId?: string | null;
    duplicateOfTicketId?: string | null;
    duplicateReason?: "exact_hash" | "perceptual_hash" | "composite_key";
    duplicateDistance?: number | null;
    duplicateResolution?: "pending" | "kept_both" | "replaced" | "discarded" | null;
  } = {},
): MockReceiptJob {
  const status = options.status ?? "saved";
  const total = options.total ?? "44.95";
  return {
    id,
    status,
    duplicate_of_upload_id: options.duplicateOfUploadId ?? null,
    duplicate_of_ticket_id: options.duplicateOfTicketId ?? null,
    duplicate_reason: options.duplicateReason ?? "perceptual_hash",
    duplicate_distance: options.duplicateDistance ?? 2,
    duplicate_resolution:
      options.duplicateResolution === undefined
        ? "pending"
        : options.duplicateResolution,
    parse_result:
      status === "saved"
        ? {
            tickets: [
              {
                supermarket: options.supermarket ?? "Mercado Norte HD",
                date: "2026-12-10",
                total_amount: total,
                currency: options.currency ?? "MXN",
                tax_id: "30548083156",
                category: "Groceries",
              },
            ],
            items: [
              {
                name: "Cafe Premium",
                quantity: "1",
                price: total,
                total,
              },
            ],
            adjustments: [],
          }
        : null,
  };
}

export function createInitialSeed(): MockApiState {
  const baseTicket: MockTicket = {
    id: SEED_TICKET_ID,
    supermarket: "Mercado Norte",
    date: "2026-12-10 11:24:00",
    total_amount: 44.95,
    currency: "MXN",
    og_ticket_url: `receipt-upload:${SEED_UPLOAD_LINKED_ID}`,
    address: "Centro",
    payment_method: "Visa",
    discount: {
      desc_items: [{ desc_name: "Offer", desc_amount: 5 }],
      desc_total: 5,
    },
    ticket_items: [{ name: "Cafe", quantity: 1, price: 49.95, total: 49.95 }],
  };

  const usdTicket: MockTicket = {
    ...baseTicket,
    id: SEED_TICKET_USD_ID,
    supermarket: "Panaderia",
    currency: "USD",
    og_ticket_url: "",
    discount: {
      desc_items: [{ desc_name: "Offer", desc_amount: 5 }],
      desc_total: 5,
    },
    ticket_items: [{ name: "Cafe", quantity: 1, price: 49.95, total: 49.95 }],
  };

  const seedJob: MockReceiptJob = {
    id: SEED_JOB_ID,
    status: "saved",
    parse_result: {
      tickets: [
        { supermarket: "Papelera", date: "2026-12-11", total_amount: "16" },
      ],
      items: [{ name: "Tinta", price: "14", quantity: "1", total: "14" }],
      adjustments: [],
    },
  };

  return {
    tickets: [baseTicket, usdTicket],
    jobs: [seedJob],
    vendorRules: [],
    schemas: [],
    inboundEmailConfig: {
      id: "77777777-7777-4777-8777-777777777777",
      address: "test-receipts@in.linewise.app",
      local_part: "test-receipts",
      domain: "in.linewise.app",
      allow_any_sender: false,
      allowed_senders: ["test@example.com"],
      is_active: true,
    },
    inboundEmailLogs: [],
    validResetTokens: ["valid-reset-token"],
    linkedUploadDeleted: false,
    repeatSeedJobInList: true,
    sessionToken: DEFAULT_SESSION_TOKEN,
  };
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function parseJsonBody(rawBody: string): Record<string, unknown> {
  if (!rawBody) return {};
  try {
    return JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function applyTicketPatch(
  hit: MockTicket,
  body: Record<string, unknown>,
): MockTicket {
  if (typeof body.supermarket === "string") hit.supermarket = body.supermarket;
  if (typeof body.address === "string") hit.address = body.address;
  if (typeof body.date === "string") hit.date = body.date;
  if (typeof body.payment_method === "string") {
    hit.payment_method = body.payment_method;
  }
  if (typeof body.tax_id === "string") hit.tax_id = body.tax_id;
  if (typeof body.currency === "string") hit.currency = body.currency;
  if (typeof body.category === "string") hit.category = body.category;
  if (typeof body.total_amount === "number") hit.total_amount = body.total_amount;
  if (typeof body.taxes === "number") hit.taxes = body.taxes;
  if (typeof body.perceptions === "number") hit.perceptions = body.perceptions;
  if (typeof body.review_status === "string") {
    hit.review_status = body.review_status;
  }
  if (Array.isArray(body.ticket_items)) {
    hit.ticket_items = body.ticket_items.map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        name: String(rec.name ?? ""),
        quantity: Number(rec.quantity ?? 1),
        price: Number(rec.price ?? 0),
        total: Number(rec.total ?? 0),
      };
    });
  }
  if (Array.isArray(body.discounts)) {
    const descItems = body.discounts.map((entry) => {
      const rec = entry as Record<string, unknown>;
      return {
        desc_name: String(rec.desc_name ?? "Discount"),
        desc_amount: Math.abs(Number(rec.desc_amount ?? 0)),
      };
    });
    hit.discount = {
      desc_items: descItems,
      desc_total: descItems.reduce((sum, item) => sum + item.desc_amount, 0),
    };
  }

  const nextProvenance: Record<string, unknown> = {
    ...(hit.provenance ?? {}),
  };
  if (Array.isArray(body.tax_lines)) {
    nextProvenance.tax_lines = body.tax_lines;
  }
  hit.provenance = nextProvenance;

  const nextDecisions: Record<string, unknown> = {
    ...(hit.review_decisions ?? {}),
    ...(body.review_decisions && typeof body.review_decisions === "object"
      ? (body.review_decisions as Record<string, unknown>)
      : {}),
  };
  if (body.math_override === null) {
    delete nextDecisions.math_override;
  } else if (body.math_override && typeof body.math_override === "object") {
    const ov = body.math_override as Record<string, unknown>;
    nextDecisions.math_override = {
      reason: String(ov.reason ?? ""),
      note: typeof ov.note === "string" ? ov.note : null,
      delta_accepted: Number(ov.delta_accepted ?? 0),
      overridden_by: "test@example.com",
      overridden_at: new Date().toISOString(),
    };
  }
  hit.review_decisions = nextDecisions;
  hit.revision = (hit.revision ?? 1) + 1;
  return hit;
}

export class MockApiServer {
  public state: MockApiState = createInitialSeed();
  public requests: RecordedRequest[] = [];
  private overrides: RouteOverride[] = [];
  private server: http.Server | null = null;

  constructor(private readonly port: number = MOCK_API_PORT) {}

  reset(seed?: Partial<MockApiState>): void {
    const fresh = createInitialSeed();
    this.state = { ...fresh, ...(seed ?? {}) };
    this.requests = [];
    this.overrides = [];
  }

  override(
    method: string,
    match: string | RegExp,
    handler: MockRouteHandler,
  ): void {
    this.overrides.unshift({
      method: method.toUpperCase(),
      match,
      handler,
    });
  }

  async start(): Promise<void> {
    if (this.server) return;
    this.server = http.createServer((req, res) => {
      const fullUrl = req.url ?? "/";
      const pathname = fullUrl.split("?")[0];
      const method = (req.method ?? "GET").toUpperCase();
      const chunks: Buffer[] = [];

      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const recorded: RecordedRequest = {
          method,
          path: pathname,
          url: fullUrl,
          headers: req.headers,
          rawBody,
          jsonBody: () => parseJsonBody(rawBody),
        };
        this.requests.push(recorded);
        void this.handleRequest(recorded, res);
      });
    });

    await new Promise<void>((resolve, reject) => {
      this.server?.once("error", reject);
      this.server?.listen(this.port, LOOPBACK_HOST, () => resolve());
    });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const target = this.server;
    this.server = null;
    await new Promise<void>((resolve) => target.close(() => resolve()));
  }

  private async handleRequest(
    req: RecordedRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    const matchedOverride = this.overrides.find(
      (entry) =>
        (entry.method === "*" || entry.method === req.method) &&
        (typeof entry.match === "string"
          ? entry.match === req.path
          : entry.match.test(req.path)),
    );
    if (matchedOverride) {
      await matchedOverride.handler(req, res, this.state);
      return;
    }

    const { path, method } = req;
    const { state } = this;

    if (path === "/auth/login" && method === "POST") {
      return sendJson(res, 200, { access_token: state.sessionToken });
    }
    if (path === "/auth/register" && method === "POST") {
      return sendJson(res, 200, { ok: true });
    }
    if (path === "/auth/forgot-password" && method === "POST") {
      return sendJson(res, 200, { ok: true });
    }
    if (path === "/auth/reset-password" && method === "POST") {
      const body = req.jsonBody();
      const token = typeof body.token === "string" ? body.token.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!token || password.length < 6 || !state.validResetTokens.includes(token)) {
        return sendJson(res, 400, { message: "Invalid or expired reset token." });
      }
      state.validResetTokens = state.validResetTokens.filter((t) => t !== token);
      return sendJson(res, 200, { ok: true });
    }

    if (req.headers.authorization !== `Bearer ${state.sessionToken}`) {
      return sendJson(res, 401, {});
    }

    if (path === "/channels/email/config" && method === "GET") {
      return sendJson(res, 200, state.inboundEmailConfig);
    }
    if (path === "/channels/email/config" && method === "PATCH") {
      Object.assign(state.inboundEmailConfig, req.jsonBody());
      return sendJson(res, 200, state.inboundEmailConfig);
    }
    if (path === "/channels/email/logs" && method === "GET") {
      return sendJson(res, 200, state.inboundEmailLogs);
    }
    if (path === "/channels/gmail/config" && method === "GET") {
      return sendJson(res, 200, {
        connected: false,
        status: "disconnected",
        mailbox_email: null,
        watch_label_id: null,
        watch_label_name: null,
        post_action: "keep",
        processed_label_id: null,
        processed_label_name: null,
        is_active: false,
        has_modify_scope: false,
        last_synced_at: null,
        last_error: null,
      });
    }

    if (path === "/profile" && method === "GET") {
      return sendJson(res, 200, { username: "test@example.com", userId: "test" });
    }

    if (path === "/vendor-rules" && method === "GET") {
      return sendJson(res, 200, state.vendorRules);
    }
    if (path === "/vendor-rules" && method === "POST") {
      const b = req.jsonBody();
      const rule: MockVendorRule = {
        id: `55555555-5555-4555-8555-${String(state.vendorRules.length + 1).padStart(12, "0")}`,
        match_tax_id: b.tax_id
          ? String(b.tax_id).replace(/[^0-9A-Za-z]/g, "").toUpperCase()
          : null,
        match_vendor_normalized: b.vendor
          ? String(b.vendor).toLowerCase().trim()
          : null,
        canonical_vendor_name: b.vendor ? String(b.vendor) : null,
        default_category: b.category ? String(b.category) : null,
        default_gl_account: null,
        default_tax_code: null,
        field_overrides: {},
        auto_approve: Boolean(b.auto_approve),
        retroactive: Boolean(b.retroactive),
        hit_count: 0,
        is_active: true,
        updated_tickets: 0,
      };
      state.vendorRules.unshift(rule);
      return sendJson(res, 200, rule);
    }
    if (path.startsWith("/vendor-rules/") && method === "PATCH") {
      const id = decodeURIComponent(path.slice("/vendor-rules/".length));
      const target = state.vendorRules.find((r) => r.id === id);
      if (!target) return sendJson(res, 404, {});
      Object.assign(target, req.jsonBody());
      return sendJson(res, 200, { ...target, updated_tickets: 0 });
    }
    if (path.startsWith("/vendor-rules/") && method === "DELETE") {
      const id = decodeURIComponent(path.slice("/vendor-rules/".length));
      const idx = state.vendorRules.findIndex((r) => r.id === id);
      if (idx === -1) return sendJson(res, 404, {});
      state.vendorRules.splice(idx, 1);
      return sendJson(res, 200, { deleted: true, id });
    }

    if (path === "/items" && method === "GET") {
      const firstTicket = state.tickets[0];
      const firstItem = firstTicket?.ticket_items[0];
      return sendJson(
        res,
        200,
        firstItem && firstTicket ? [{ ...firstItem, ticketId: firstTicket.id }] : [],
      );
    }

    if (path === "/schemas" && method === "GET") {
      return sendJson(res, 200, state.schemas);
    }
    if (path === "/schemas" && method === "POST") {
      const body = req.jsonBody();
      const now = new Date().toISOString();
      const created: MockSchema = {
        id: `66666666-6666-4666-8666-${String(state.schemas.length + 1).padStart(12, "0")}`,
        user_email: "test@example.com",
        scope_type: String(body.scope_type || "tenant"),
        scope_id: body.scope_id ? String(body.scope_id) : null,
        name: String(body.name || "Untitled"),
        version: 1,
        json_schema: (body.json_schema as Record<string, unknown>) ?? {},
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      state.schemas.push(created);
      return sendJson(res, 200, created);
    }
    if (path.startsWith("/schemas/") && path.endsWith("/validate") && method === "POST") {
      const firstSchema = state.schemas[0];
      return sendJson(res, 200, {
        valid: true,
        errors: [],
        schema_id: firstSchema?.id,
        version: firstSchema?.version ?? 1,
      });
    }
    if (path.startsWith("/schemas/") && method === "PATCH") {
      const id = decodeURIComponent(path.slice("/schemas/".length));
      const found = state.schemas.find((s) => s.id === id);
      if (!found) return sendJson(res, 404, {});
      Object.assign(found, req.jsonBody(), { version: found.version + 1 });
      return sendJson(res, 200, found);
    }
    if (path.startsWith("/schemas/") && method === "DELETE") {
      const id = decodeURIComponent(path.slice("/schemas/".length));
      const idx = state.schemas.findIndex((s) => s.id === id);
      if (idx >= 0) state.schemas.splice(idx, 1);
      return sendJson(res, 200, { id, deleted: true });
    }

    if (path === "/tickets" && method === "GET") {
      const sp = new URL(req.url, `http://${LOOPBACK_HOST}:${this.port}`).searchParams;
      const page = Number(sp.get("page") || 1);
      const limit = Number(sp.get("limit") || 10);
      const startIndex = (page - 1) * limit;
      const slice = state.tickets.slice(startIndex, startIndex + limit);
      const currencies = Array.from(
        new Set(state.tickets.map((t) => t.currency || "ARS")),
      ).sort();
      return sendJson(res, 200, {
        tickets: slice,
        total: state.tickets.length,
        limit,
        page,
        hasNextPage: startIndex + limit < state.tickets.length,
        summary: {
          total_all: state.tickets.length,
          needs_review_count: state.tickets.filter(
            (t) => t.review_status === "needs_review",
          ).length,
          verified_count: state.tickets.filter(
            (t) => t.review_status !== "needs_review",
          ).length,
          touchless_count: state.tickets.length,
          synced_this_month: state.tickets.length,
          currencies,
        },
      });
    }
    if (path.startsWith("/tickets/") && method === "GET") {
      const id = decodeURIComponent(path.slice("/tickets/".length));
      const hit = state.tickets.find((t) => t.id === id) ?? null;
      return sendJson(res, 200, hit);
    }
    if (path.startsWith("/tickets/") && method === "PATCH") {
      const id = decodeURIComponent(path.slice("/tickets/".length));
      const hit = state.tickets.find((t) => t.id === id);
      if (!hit) return sendJson(res, 404, {});
      return sendJson(res, 200, applyTicketPatch(hit, req.jsonBody()));
    }
    if (path.startsWith("/tickets/") && method === "DELETE") {
      const id = decodeURIComponent(path.slice("/tickets/".length));
      const idx = state.tickets.findIndex((t) => t.id === id);
      if (idx === -1) return sendJson(res, 404, {});
      state.tickets.splice(idx, 1);
      return sendJson(res, 200, { deleted: true, id });
    }

    if (path === "/stats" && method === "GET") {
      return sendJson(res, 200, [
        { id: "TOTAL_COUNT", data: state.tickets.length },
        { id: "TOTAL_SPENT", data: 89.9 },
      ]);
    }

    if (path === "/receipt-uploads" && method === "POST") {
      const headerId = req.headers["idempotency-key"];
      const id = typeof headerId === "string" ? headerId : "";
      if (!id) return sendJson(res, 400, { message: "Missing idempotency-key" });
      const contentType = String(req.headers["content-type"] ?? "");
      if (!/^multipart\/form-data/.test(contentType)) {
        return sendJson(res, 400, { message: "Expected multipart/form-data" });
      }
      const created: MockReceiptJob = {
        id,
        status: "saved",
        parse_result: {
          tickets: [
            { supermarket: "Papelera", date: "2026-12-11", total_amount: "14" },
          ],
          items: [{ name: "Tinta", price: "14", quantity: "1", total: "14" }],
          adjustments: [],
        },
      };
      state.jobs.push(created);
      return sendJson(res, 200, { id, status: "processing" });
    }
    if (path === "/receipt-uploads" && method === "GET") {
      const visible = state.jobs.filter(
        (j) => !j.ticket_id && j.duplicate_resolution !== "discarded",
      );
      if (state.repeatSeedJobInList && visible[0]) {
        return sendJson(res, 200, [
          ...visible,
          visible[0],
          ...(state.linkedUploadDeleted
            ? []
            : [{ ...visible[0], id: SEED_UPLOAD_LINKED_ID }]),
        ]);
      }
      return sendJson(res, 200, visible);
    }
    if (
      path.startsWith("/receipt-uploads/") &&
      (path.endsWith("/preview") || path.endsWith("/original")) &&
      method === "GET"
    ) {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(SAMPLE_PNG_BYTES);
      return;
    }
    if (
      path.startsWith("/receipt-uploads/") &&
      path.endsWith("/resolve-duplicate") &&
      method === "POST"
    ) {
      const uploadId = decodeURIComponent(
        path.slice("/receipt-uploads/".length, -"/resolve-duplicate".length),
      );
      const job = state.jobs.find((j) => j.id === uploadId);
      if (!job) return sendJson(res, 404, { message: "Upload not found" });
      const action = String(req.jsonBody().action ?? "");
      if (!["keep_both", "replace", "discard"].includes(action)) {
        return sendJson(res, 400, { message: "Invalid duplicate action" });
      }

      if (action === "keep_both") {
        job.duplicate_resolution = "kept_both";
        return sendJson(res, 200, job);
      }

      if (action === "discard") {
        job.duplicate_resolution = "discarded";
        return sendJson(res, 200, job);
      }

      // action === "replace"
      if (job.duplicate_of_ticket_id) {
        if (job.status !== "saved" || !job.parse_result?.tickets?.[0]) {
          return sendJson(res, 409, {
            message: "Incoming upload must finish parsing before replacing a saved ticket.",
          });
        }
        const targetTicket = state.tickets.find(
          (t) => t.id === job.duplicate_of_ticket_id,
        );
        if (!targetTicket) {
          return sendJson(res, 404, { message: "Matched ticket not found" });
        }
        const header = job.parse_result.tickets[0];
        targetTicket.supermarket = header.supermarket || targetTicket.supermarket;
        targetTicket.total_amount = Number(
          header.total_amount ?? targetTicket.total_amount,
        );
        if (header.currency) targetTicket.currency = header.currency;
        if (header.category) targetTicket.category = header.category;
        targetTicket.og_ticket_url = `receipt-upload:${job.id}`;
        targetTicket.receipt_upload_id = job.id;
        targetTicket.discount = { desc_items: [], desc_total: 0 };
        targetTicket.taxes = 0;
        targetTicket.perceptions = 0;
        targetTicket.review_status = "verified";
        targetTicket.revision = (targetTicket.revision ?? 1) + 1;
        targetTicket.ticket_items = (job.parse_result.items ?? []).map((item) => ({
          name: item.name || "Item",
          quantity: Number(item.quantity ?? 1),
          price: Number(item.price ?? 0),
          total: Number(item.total ?? 0),
        }));
        job.duplicate_resolution = "replaced";
        job.ticket_id = targetTicket.id;
        return sendJson(res, 200, { ...job, ticket_id: targetTicket.id });
      }

      if (job.duplicate_of_upload_id) {
        const oldIdx = state.jobs.findIndex(
          (j) => j.id === job.duplicate_of_upload_id,
        );
        if (oldIdx >= 0) {
          state.jobs.splice(oldIdx, 1);
        }
        job.duplicate_resolution = "replaced";
        return sendJson(res, 200, job);
      }

      return sendJson(res, 409, { message: "No matched duplicate target to replace" });
    }
    if (
      path.startsWith("/receipt-uploads/") &&
      path.endsWith("/save") &&
      method === "POST"
    ) {
      const uploadId = decodeURIComponent(
        path.slice("/receipt-uploads/".length, -"/save".length),
      );
      const job = state.jobs.find((j) => j.id === uploadId);
      if (job?.ticket_id) {
        return sendJson(res, 200, {
          ticket_id: job.ticket_id,
          already_saved: true,
        });
      }
      const body = req.jsonBody();
      const header = job?.parse_result?.tickets?.[0];
      const newTicketId = `99999999-9999-4999-8999-${String(state.tickets.length + 1).padStart(12, "0")}`;
      const baseTicket: MockTicket = {
        id: newTicketId,
        supermarket: header?.supermarket || "Saved Receipt",
        date: header?.date || "2026-12-20",
        total_amount: Number(header?.total_amount ?? 0),
        currency: header?.currency || "ARS",
        og_ticket_url: `receipt-upload:${uploadId}`,
        receipt_upload_id: uploadId,
        address: header?.address || "",
        payment_method: header?.payment_method || "",
        tax_id: header?.tax_id || "",
        category: header?.category || "",
        taxes: 0,
        perceptions: 0,
        review_status: "verified",
        revision: 1,
        discount: { desc_items: [], desc_total: 0 },
        ticket_items: (job?.parse_result?.items ?? []).map((item) => ({
          name: item.name || "Item",
          quantity: Number(item.quantity ?? 1),
          price: Number(item.price ?? 0),
          total: Number(item.total ?? 0),
        })),
      };
      if (Object.keys(body).length > 0) {
        applyTicketPatch(baseTicket, body);
      }
      state.tickets.unshift(baseTicket);
      if (job) {
        job.ticket_id = newTicketId;
      }
      return sendJson(res, 200, {
        ticket_id: newTicketId,
        already_saved: false,
      });
    }
    if (path.startsWith("/receipt-uploads/") && method === "DELETE") {
      const id = decodeURIComponent(path.slice("/receipt-uploads/".length));
      if (id === SEED_UPLOAD_LINKED_ID) {
        state.linkedUploadDeleted = true;
        return sendJson(res, 200, { deleted: true, id });
      }
      const idx = state.jobs.findIndex((j) => j.id === id);
      if (idx === -1) return sendJson(res, 404, {});
      state.jobs.splice(idx, 1);
      return sendJson(res, 200, { deleted: true, id });
    }
    if (path.startsWith("/receipt-uploads/") && method === "GET") {
      const id = decodeURIComponent(path.slice("/receipt-uploads/".length));
      if (id === SEED_UPLOAD_LINKED_ID) {
        return sendJson(res, 200, {
          id: SEED_UPLOAD_LINKED_ID,
          status: "saved",
          ticket_id: SEED_TICKET_ID,
          parse_result: null,
        });
      }
      const found = state.jobs.find((j) => j.id === id);
      if (found) return sendJson(res, 200, found);
      return sendJson(res, 404, {});
    }

    return sendJson(res, 404, {});
  }
}
