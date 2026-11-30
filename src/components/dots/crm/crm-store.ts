// Dots CRM store: contacts, pipeline stages and an activity feed kept in
// localStorage. There is no /api/crm route yet — the server only exposes the
// HighLevel *connection* (/api/highlevel), never contacts — so this store is
// honest demo data the person can actually edit, clearly marked in the UI.
// When a CRM endpoint lands, swap loadCrmState/saveCrmState for api() calls;
// the shapes below already mirror what a contacts API would return.

export type CrmStage = "lead" | "qualified" | "customer" | "former";

export const CRM_STAGES: readonly CrmStage[] = ["lead", "qualified", "customer", "former"];

export interface CrmContact {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  stage: CrmStage;
  owner: string;
  tags: string[];
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export type CrmActivityKind = "added" | "updated" | "stage" | "removed";

export interface CrmActivityItem {
  id: string;
  at: number;
  kind: CrmActivityKind;
  contactId: string;
  contactName: string;
  /** Stage transition detail, e.g. "lead → customer"; empty for other kinds. */
  detail: string;
}

export interface CrmState {
  version: 1;
  /** Always true while the store is local: the UI shows the demo badge from this. */
  demo: true;
  contacts: CrmContact[];
  activity: CrmActivityItem[];
}

export const CRM_STORAGE_KEY = "whilo.dots.crm.v1";
const ACTIVITY_LIMIT = 200;

export interface CrmContactInput {
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  stage?: CrmStage;
  owner?: string;
  tags?: string[];
  notes?: string;
}

const STAGE_SET = new Set<string>(CRM_STAGES);

function isStage(value: unknown): value is CrmStage {
  return typeof value === "string" && STAGE_SET.has(value);
}

function uid(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Demo rows so the surface is usable before any real CRM exists. Times are relative to `now`. */
export function seedCrmState(now: number): CrmState {
  const day = 86_400_000;
  const contact = (partial: Omit<CrmContact, "createdAt" | "updatedAt"> & { age: number }): CrmContact => {
    const { age, ...fields } = partial;
    return { ...fields, createdAt: now - age * day, updatedAt: now - Math.max(0, age - 1) * day };
  };
  const contacts: CrmContact[] = [
    contact({ id: "demo-ana", name: "Ana Ribeiro", company: "Clínica Sorriso", email: "ana@sorrisoclinica.example", phone: "+55 11 90000-0001", stage: "customer", owner: "Whilo", tags: ["health", "recurring"], notes: "Monthly plan, renews on the 10th.", age: 21 }),
    contact({ id: "demo-bruno", name: "Bruno Alves", company: "Padaria Trigo Bom", email: "bruno@trigobom.example", phone: "+55 11 90000-0002", stage: "qualified", owner: "Whilo", tags: ["local"], notes: "", age: 12 }),
    contact({ id: "demo-carla", name: "Carla Nunes", company: "Studio Nunes", email: "carla@studionunes.example", phone: "", stage: "lead", owner: "", tags: [], notes: "Came in through the Instagram campaign.", age: 5 }),
    contact({ id: "demo-diego", name: "Diego Martins", company: "Auto Peças Central", email: "diego@autopecas.example", phone: "+55 11 90000-0004", stage: "lead", owner: "Whilo", tags: ["wholesale"], notes: "", age: 3 }),
    contact({ id: "demo-elisa", name: "Elisa Prado", company: "Consultório Dra. Elisa", email: "elisa@consultorioe.example", phone: "+55 11 90000-0005", stage: "customer", owner: "Whilo", tags: ["health"], notes: "Prefers WhatsApp over email.", age: 40 }),
    contact({ id: "demo-fabio", name: "Fábio Costa", company: "Costa Advocacia", email: "fabio@costaadv.example", phone: "", stage: "qualified", owner: "", tags: ["legal"], notes: "", age: 8 }),
    contact({ id: "demo-gabi", name: "Gabriela Lima", company: "Lumina Estética", email: "gabi@luminaest.example", phone: "+55 11 90000-0007", stage: "former", owner: "Whilo", tags: [], notes: "Churned after the price change; win-back candidate.", age: 60 }),
    contact({ id: "demo-henrique", name: "Henrique Sales", company: "Sales Tech", email: "henrique@salestech.example", phone: "+55 11 90000-0008", stage: "lead", owner: "", tags: ["saas"], notes: "", age: 1 }),
  ];
  return {
    version: 1,
    demo: true,
    contacts,
    activity: [
      { id: uid(), at: now - day, kind: "added", contactId: "demo-henrique", contactName: "Henrique Sales", detail: "" },
      { id: uid(), at: now - 2 * day, kind: "stage", contactId: "demo-bruno", contactName: "Bruno Alves", detail: "lead → qualified" },
      { id: uid(), at: now - 4 * day, kind: "added", contactId: "demo-diego", contactName: "Diego Martins", detail: "" },
      { id: uid(), at: now - 6 * day, kind: "updated", contactId: "demo-fabio", contactName: "Fábio Costa", detail: "" },
      { id: uid(), at: now - 9 * day, kind: "stage", contactId: "demo-gabi", contactName: "Gabriela Lima", detail: "customer → former" },
    ],
  };
}

function isContact(value: unknown): value is CrmContact {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return typeof c.id === "string" && typeof c.name === "string" && isStage(c.stage)
    && typeof c.createdAt === "number" && typeof c.updatedAt === "number";
}

function isActivity(value: unknown): value is CrmActivityItem {
  if (!value || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  return typeof a.id === "string" && typeof a.at === "number" && typeof a.contactId === "string"
    && typeof a.contactName === "string" && typeof a.detail === "string";
}

/** Reads the stored CRM, reseeding demo data when the key is absent or the payload is unreadable. */
export function loadCrmState(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage, now = Date.now()): CrmState {
  try {
    const raw = storage?.getItem(CRM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CrmState>;
      if (parsed.version === 1 && Array.isArray(parsed.contacts) && Array.isArray(parsed.activity)) {
        return {
          version: 1,
          demo: true,
          contacts: parsed.contacts.filter(isContact),
          activity: parsed.activity.filter(isActivity).slice(-ACTIVITY_LIMIT),
        };
      }
    }
  } catch {
    // Corrupt payload: fall through to a fresh seed rather than showing nothing.
  }
  return seedCrmState(now);
}

export function persistCrmState(state: CrmState, storage: Pick<Storage, "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage): void {
  try {
    storage?.setItem(CRM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable: the page still works for this session.
  }
}

function pushActivity(state: CrmState, kind: CrmActivityKind, contact: Pick<CrmContact, "id" | "name">, detail = "", at = Date.now()): CrmActivityItem[] {
  return [...state.activity, { id: uid(), at, kind, contactId: contact.id, contactName: contact.name, detail }].slice(-ACTIVITY_LIMIT);
}

function normalize(input: CrmContactInput): Omit<CrmContact, "id" | "createdAt" | "updatedAt"> {
  return {
    name: input.name.trim(),
    company: (input.company ?? "").trim(),
    email: (input.email ?? "").trim(),
    phone: (input.phone ?? "").trim(),
    stage: isStage(input.stage) ? input.stage : "lead",
    owner: (input.owner ?? "").trim(),
    tags: [...new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean))],
    notes: (input.notes ?? "").trim(),
  };
}

export function addCrmContact(state: CrmState, input: CrmContactInput, now = Date.now()): CrmState {
  const data = normalize(input);
  if (!data.name) return state;
  const contact: CrmContact = { id: uid(), ...data, createdAt: now, updatedAt: now };
  return { ...state, contacts: [...state.contacts, contact], activity: pushActivity(state, "added", contact, "", now) };
}

export function updateCrmContact(state: CrmState, id: string, input: CrmContactInput, now = Date.now()): CrmState {
  const existing = state.contacts.find((contact) => contact.id === id);
  if (!existing) return state;
  const data = normalize(input);
  if (!data.name) return state;
  const stageChanged = data.stage !== existing.stage;
  const contact: CrmContact = { ...existing, ...data, updatedAt: now };
  const kind: CrmActivityKind = stageChanged ? "stage" : "updated";
  const detail = stageChanged ? `${existing.stage} → ${data.stage}` : "";
  return {
    ...state,
    contacts: state.contacts.map((candidate) => (candidate.id === id ? contact : candidate)),
    activity: pushActivity(state, kind, contact, detail, now),
  };
}

export function moveCrmContact(state: CrmState, id: string, stage: CrmStage, now = Date.now()): CrmState {
  const existing = state.contacts.find((contact) => contact.id === id);
  if (!existing || existing.stage === stage) return state;
  return updateCrmContact(state, id, { ...existing, stage }, now);
}

export function removeCrmContact(state: CrmState, id: string, now = Date.now()): CrmState {
  const existing = state.contacts.find((contact) => contact.id === id);
  if (!existing) return state;
  return {
    ...state,
    contacts: state.contacts.filter((contact) => contact.id !== id),
    activity: pushActivity(state, "removed", existing, "", now),
  };
}

export interface CrmFilter {
  query: string;
  stage: CrmStage | "all";
}

export function filterCrmContacts(contacts: readonly CrmContact[], filter: CrmFilter): CrmContact[] {
  const query = filter.query.trim().toLowerCase();
  return contacts.filter((contact) => {
    if (filter.stage !== "all" && contact.stage !== filter.stage) return false;
    if (!query) return true;
    return [contact.name, contact.company, contact.email, contact.phone, contact.owner, ...contact.tags]
      .join(" ").toLowerCase().includes(query);
  });
}

export function crmStageCounts(contacts: readonly CrmContact[]): Record<CrmStage, number> {
  const counts: Record<CrmStage, number> = { lead: 0, qualified: 0, customer: 0, former: 0 };
  for (const contact of contacts) counts[contact.stage] += 1;
  return counts;
}

/** Neighbouring stage for the pipeline arrows; null at either end. */
export function adjacentStage(stage: CrmStage, direction: -1 | 1): CrmStage | null {
  const index = CRM_STAGES.indexOf(stage) + direction;
  return CRM_STAGES[index] ?? null;
}
