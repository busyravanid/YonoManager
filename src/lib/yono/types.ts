export type Role = "admin" | "member";
export type PersonStatus = "active" | "inactive";
export type UsageStatus = "not_used" | "used";

export type Me = {
  id: string;
  fullName: string;
  mobile: string;
  age: number | null;
  isAdult: boolean;
  status: PersonStatus;
  role: Role;
  notes: string;
  consentAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasLogin: boolean;
  loginId: string | null;
};

export type Stat = { label: string; value: number };
export type Mine = {
  used: number;
  notUsed: number;
  total: number;
  banks: number;
  unread: number;
};

export type Snippet = {
  id: string;
  fullName: string;
  mobile: string;
  status: PersonStatus;
  isAdult: boolean;
  updatedAt: string;
  usedCount: number;
  bankCount: number;
  banks?: { id: string; last4: string; ifsc: string; bankName: string; holderName: string; status: PersonStatus }[];
};

export type BankCard = {
  id: string;
  participantId: string;
  personName: string;
  personMobile?: string;
  last4: string;
  ifsc: string;
  bankName: string;
  holderName: string;
  status: PersonStatus;
  createdAt: string;
  updatedAt: string;
  history: { action: string; detail: string; createdAt: string }[];
  appUsage: { appId: string; appName: string; status: UsageStatus; usedOn: string | null }[];
  appLogos?: { appId: string; appName: string; logo: string | null }[];
};

export type AppTile = {
  id: string;
  name: string;
  logo: string | null;
  bankName: string;
  status: "active" | "paused";
  notes: string;
  sortOrder: number;
  usedCount: number | null;
  mineStatus: UsageStatus;
};

export type UsageTile = {
  id: string;
  name: string;
  logo: string | null;
  bankName: string;
  appStatus: "active" | "paused";
  usageStatus: UsageStatus;
  usedOn: string | null;
  notes: string;
};

export type Action =
  | { type: "bootstrap"; deviceId: string }
  | {
      type: "createManagedUser";
      loginId: string;
      password: string;
      fullName: string;
      mobile: string;
      isAdult: boolean;
      consent: boolean;
    }
  | {
      type: "savePerson";
      id?: string;
      fullName: string;
      mobile: string;
      age: number | null;
      isAdult: boolean;
      status: PersonStatus;
      notes: string;
      consent: boolean;
    }
  | { type: "erasePerson"; id: string }
  | { type: "setRole"; participantId: string; role: Role }
  | {
      type: "search";
      q: string;
      bank: string;
      status: "" | PersonStatus;
      usage: "" | UsageStatus;
      appId: string;
      from: string;
      to: string;
    }
  | { type: "listPeople" }
  | { type: "getPerson"; id: string }
  | {
      type: "saveBank";
      id?: string;
      participantId: string;
      accountNumber: string;
      confirmAccount: string;
      ifsc: string;
      bankName: string;
      holderName: string;
      status: PersonStatus;
    }
  | { type: "revealBank"; id: string }
  | { type: "deleteBank"; id: string }
  | { type: "listBanks" }
  | { type: "listApps" }
  | {
      type: "saveApp";
      id: string;
      name: string;
      bankName: string;
      status: "active" | "paused";
      notes: string;
      logo: string | null;
    }
  | { type: "setBankLogos"; bankId: string; appIds: string[] }
  | {
      type: "setBankUsage";
      bankId: string;
      appId: string;
      status: UsageStatus;
    }
  | {
      type: "setUsage";
      participantId: string;
      appId: string;
      status: UsageStatus;
      usedOn: string;
      notes: string;
    }
  | {
      type: "sendNotification";
      title: string;
      body: string;
      imageUrl: string;
      clickUrl: string;
      audience: "all" | "one";
      participantId: string;
    }
  | { type: "listNotifications" }
  | { type: "markRead"; receiptId: string }
  | { type: "peekUnread" }
  | { type: "listAudit" }
  | { type: "exportBackup" }
  | { type: "importBackup"; json: string };

export type Err = { ok: false; error: string; duplicateParticipantId?: string };
