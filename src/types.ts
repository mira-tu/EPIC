export type Role = 'user' | 'staff' | 'admin';

export type AppTab = 'home' | 'reports' | 'messages' | 'guide' | 'settings';

export type ScamType =
  | 'Phishing'
  | 'Investment'
  | 'Fake Seller'
  | 'Identity Theft'
  | 'Other';

export type PriorityLevel = 'low' | 'medium' | 'high';

export type ReportStatus =
  | 'submitted'
  | 'verified'
  | 'forwarded'
  | 'under_investigation'
  | 'resolved';

export interface Announcement {
  id: string;
  title: string;
  body: string;
  tag: string;
  createdAt: string;
}

export interface SafetyTip {
  id: string;
  title: string;
  body: string;
}

export interface GuidanceItem {
  id: string;
  question: string;
  answer: string;
}

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  mobile: string;
  barangay: string;
  role: Role;
  createdAt: string;
}

export interface ReportMessage {
  id: string;
  senderName: string;
  senderRole: Role;
  senderLabel: string;
  body: string;
  createdAt: string;
}

export interface ReportEvent {
  id: string;
  title: string;
  detail: string;
  eventType: string;
  actorName: string | null;
  actorRole: Role | null;
  createdAt: string;
}

export interface ReportEvidence {
  id: string;
  path: string;
  fileName: string;
  contentType: string;
  signedUrl: string | null;
  createdAt: string;
}

export interface ReportListItem {
  id: string;
  trackingCode: string;
  title: string;
  type: ScamType;
  description: string;
  reporterName: string;
  reporterEmail: string;
  barangay: string;
  priority: PriorityLevel;
  status: ReportStatus;
  assignedStaffName: string | null;
  occurredAt: string;
  createdAt: string;
  verifiedAt: string | null;
  forwardedAt: string | null;
  resolvedAt: string | null;
  investigatorAssigned: boolean;
}

export interface ReportDetail extends ReportListItem {
  evidence: ReportEvidence[];
  messages: ReportMessage[];
  events: ReportEvent[];
}

export interface EvidenceDraft {
  uri: string;
  fileName: string;
  mimeType: string;
}

export interface ReportDraft {
  type: ScamType;
  description: string;
  occurredAt: string;
  evidence: EvidenceDraft[];
}
