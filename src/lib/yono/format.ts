const IFSC_BANKS: Record<string, string> = {
  SBIN: "State Bank of India",
  HDFC: "HDFC Bank",
  ICIC: "ICICI Bank",
  PUNB: "Punjab National Bank",
  BARB: "Bank of Baroda",
  UTIB: "Axis Bank",
  KKBK: "Kotak Mahindra Bank",
  YESB: "Yes Bank",
  IDIB: "Indian Bank",
  CNRB: "Canara Bank",
  IOBA: "Indian Overseas Bank",
  CBIN: "Central Bank of India",
  UBIN: "Union Bank of India",
  BKID: "Bank of India",
  MAHB: "Bank of Maharashtra",
  FDRL: "Federal Bank",
  INDB: "IndusInd Bank",
  IDFB: "IDFC FIRST Bank",
  AUBL: "AU Small Finance Bank",
  PSIB: "Punjab & Sind Bank",
  UCBA: "UCO Bank",
  RATN: "RBL Bank",
  SIBL: "South Indian Bank",
  KVBL: "Karur Vysya Bank",
  CIUB: "City Union Bank",
  DCBL: "DCB Bank",
  JSFB: "Jana Small Finance Bank",
  ESFB: "Equitas Small Finance Bank",
  UJVN: "Ujjivan Small Finance Bank",
  AIRP: "Airtel Payments Bank",
  PYTM: "Paytm Payments Bank",
  IPOS: "India Post Payments Bank",
  FINO: "Fino Payments Bank",
  DBSS: "DBS Bank",
  HSBC: "HSBC",
  SCBL: "Standard Chartered",
  CITI: "Citibank",
  BDBL: "Bandhan Bank",
  TMBL: "Tamilnad Mercantile Bank",
  KARB: "Karnataka Bank",
  CSBK: "CSB Bank",
  DLXB: "Dhanlaxmi Bank",
  JAKA: "Jammu & Kashmir Bank",
  IBKL: "IDBI Bank",
  SRCB: "Saraswat Co-operative Bank",
  NTBL: "Nainital Bank",
  BKDN: "Dena Bank",
  CORP: "Corporation Bank",
  SYNB: "Syndicate Bank",
  ANDB: "Andhra Bank",
  VIJB: "Vijaya Bank",
  ALLA: "Allahabad Bank",
  ORBC: "Oriental Bank of Commerce",
};

export function normalizeMobile(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

export function formatMobile(mobile: string): string {
  if (mobile.length !== 10) return mobile;
  return `${mobile.slice(0, 5)} ${mobile.slice(5)}`;
}

export function isValidIfsc(ifsc: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc);
}

export function bankFromIfsc(ifsc: string): string | null {
  return IFSC_BANKS[ifsc.slice(0, 4).toUpperCase()] ?? null;
}

export function maskAccount(last4: string): string {
  return `XXXX XXXX ${last4}`;
}

export function groupAccount(account: string): string {
  return account.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function likePattern(raw: string): string {
  return `%${raw.replace(/[\\%_]/g, "\\$&")}%`;
}
