import type { Session } from '@supabase/supabase-js';

import type {
  Announcement,
  EvidenceDraft,
  Profile,
  ReportDetail,
  ReportDraft,
  ReportEvidence,
  ReportEvent,
  ReportListItem,
  ReportMessage,
  ReportStatus,
  ScamType,
} from '../types';
import { getSupabaseClient } from './supabase';
import { evidenceToArrayBuffer, getFileExtension, getMimeType } from './upload';

const REPORT_COLUMNS =
  'id, tracking_code, title, type, description, reporter_name, reporter_email, barangay, priority, status, assigned_staff_name, occurred_at, created_at, verified_at, forwarded_at, resolved_at, investigator_assigned';

const EVIDENCE_BUCKET = 'report-evidence';

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildReportTitle(type: ScamType) {
  if (type === 'Other') {
    return 'Suspicious Activity Report';
  }

  return `${type} Scam`;
}

function mapProfile(row: any): Profile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    mobile: row.mobile,
    barangay: row.barangay,
    role: row.role,
    createdAt: row.created_at,
  };
}

function mapAnnouncement(row: any): Announcement {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    tag: row.tag,
    createdAt: row.created_at,
  };
}

function mapReport(row: any): ReportListItem {
  return {
    id: row.id,
    trackingCode: row.tracking_code,
    title: row.title,
    type: row.type,
    description: row.description,
    reporterName: row.reporter_name,
    reporterEmail: row.reporter_email,
    barangay: row.barangay,
    priority: row.priority,
    status: row.status,
    assignedStaffName: row.assigned_staff_name,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
    forwardedAt: row.forwarded_at,
    resolvedAt: row.resolved_at,
    investigatorAssigned: row.investigator_assigned,
  };
}

function mapMessage(row: any): ReportMessage {
  return {
    id: row.id,
    senderName: row.sender_name,
    senderRole: row.sender_role,
    senderLabel: row.sender_role === 'admin' ? 'ACG Admin' : row.sender_role === 'staff' ? 'Barangay Staff' : 'Resident',
    body: row.body,
    createdAt: row.created_at,
  };
}

function mapEvent(row: any): ReportEvent {
  return {
    id: row.id,
    title: row.title,
    detail: row.detail,
    eventType: row.event_type,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    createdAt: row.created_at,
  };
}

function mapEvidence(row: any): ReportEvidence {
  return {
    id: row.id,
    path: row.path,
    fileName: row.file_name,
    contentType: row.content_type,
    signedUrl: null,
    createdAt: row.created_at,
  };
}

export async function getCurrentSession() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  return data.session;
}

export function subscribeToAuthChanges(listener: (session: Session | null) => void) {
  const supabase = getSupabaseClient();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    listener(session);
  });

  return subscription;
}

export async function signInWithPassword(email: string, password: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw error;
  }
}

export async function signUpUser(input: {
  email: string;
  password: string;
  fullName: string;
  mobile: string;
  barangay: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        full_name: input.fullName,
        mobile: input.mobile,
        barangay: input.barangay,
      },
    },
  });

  if (error) {
    throw error;
  }

  return data;
}

export async function signOutCurrentUser() {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }
}

export async function fetchProfile(userId: string, attempts = 6): Promise<Profile | null> {
  const supabase = getSupabaseClient();

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, mobile, barangay, role, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      if (error.code === 'PGRST116') {
        if (attempt < attempts - 1) {
          await wait(500);
          continue;
        }

        return null;
      }

      throw error;
    }

    if (data) {
      return mapProfile(data);
    }

    if (attempt < attempts - 1) {
      await wait(500);
    }
  }

  return null;
}

export async function listAnnouncements() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('announcements')
    .select('id, title, body, tag, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapAnnouncement);
}

export async function listReports() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('reports')
    .select(REPORT_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapReport);
}

export async function fetchReportDetail(reportId: string): Promise<ReportDetail | null> {
  const supabase = getSupabaseClient();

  const [reportResult, messagesResult, eventsResult, evidenceResult] = await Promise.all([
    supabase.from('reports').select(REPORT_COLUMNS).eq('id', reportId).maybeSingle(),
    supabase
      .from('report_messages')
      .select('id, sender_name, sender_role, body, created_at')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true }),
    supabase
      .from('report_events')
      .select('id, title, detail, event_type, actor_name, actor_role, created_at')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true }),
    supabase
      .from('report_evidence')
      .select('id, path, file_name, content_type, created_at')
      .eq('report_id', reportId)
      .order('created_at', { ascending: true }),
  ]);

  if (reportResult.error) {
    if (reportResult.error.code === 'PGRST116') {
      return null;
    }

    throw reportResult.error;
  }

  if (messagesResult.error) {
    throw messagesResult.error;
  }

  if (eventsResult.error) {
    throw eventsResult.error;
  }

  if (evidenceResult.error) {
    throw evidenceResult.error;
  }

  if (!reportResult.data) {
    return null;
  }

  const evidence = await Promise.all(
    (evidenceResult.data ?? []).map(async (item) => {
      const mapped = mapEvidence(item);
      const { data, error } = await supabase.storage
        .from(EVIDENCE_BUCKET)
        .createSignedUrl(mapped.path, 60 * 60);

      return {
        ...mapped,
        signedUrl: error ? null : data.signedUrl,
      };
    })
  );

  return {
    ...mapReport(reportResult.data),
    messages: (messagesResult.data ?? []).map(mapMessage),
    events: (eventsResult.data ?? []).map(mapEvent),
    evidence,
  };
}

export async function createReport(profile: Profile, draft: ReportDraft) {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from('reports')
    .insert({
      user_id: profile.id,
      title: buildReportTitle(draft.type),
      type: draft.type,
      description: draft.description.trim(),
      reporter_name: profile.fullName,
      reporter_email: profile.email,
      barangay: profile.barangay,
      priority: draft.type === 'Phishing' || draft.type === 'Investment' ? 'high' : 'medium',
      occurred_at: draft.occurredAt,
    })
    .select(REPORT_COLUMNS)
    .single();

  if (error) {
    throw error;
  }

  let uploadedCount = 0;
  let failedCount = 0;

  for (let index = 0; index < draft.evidence.length; index += 1) {
    const evidence = draft.evidence[index];
    const fileExtension = getFileExtension(evidence.fileName, evidence.mimeType);
    const contentType = getMimeType(evidence);
    const safeFileName = evidence.fileName || `evidence-${index + 1}.${fileExtension}`;
    const objectPath = `${data.id}/${profile.id}/${Date.now()}-${index}.${fileExtension}`;

    try {
      const buffer = await evidenceToArrayBuffer(evidence.uri);
      const { error: uploadError } = await supabase.storage
        .from(EVIDENCE_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      const { error: recordError } = await supabase.from('report_evidence').insert({
        report_id: data.id,
        uploaded_by: profile.id,
        path: objectPath,
        file_name: safeFileName,
        content_type: contentType,
      });

      if (recordError) {
        throw recordError;
      }

      uploadedCount += 1;
    } catch (_error) {
      failedCount += 1;
    }
  }

  return {
    report: mapReport(data),
    uploadedCount,
    failedCount,
  };
}

export async function sendMessage(input: {
  reportId: string;
  profile: Profile;
  body: string;
}) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('report_messages').insert({
    report_id: input.reportId,
    sender_id: input.profile.id,
    sender_name: input.profile.fullName,
    sender_role: input.profile.role,
    body: input.body.trim(),
  });

  if (error) {
    throw error;
  }
}

async function updateReportStatus(reportId: string, values: Partial<Record<string, unknown>>) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('reports').update(values).eq('id', reportId);

  if (error) {
    throw error;
  }
}

export async function verifyReport(reportId: string, profile: Profile) {
  await updateReportStatus(reportId, {
    status: 'verified',
    verified_at: new Date().toISOString(),
    assigned_staff_id: profile.id,
    assigned_staff_name: profile.fullName,
  });
}

export async function forwardReport(reportId: string, profile: Profile) {
  await updateReportStatus(reportId, {
    status: 'forwarded',
    forwarded_at: new Date().toISOString(),
    assigned_staff_id: profile.id,
    assigned_staff_name: profile.fullName,
  });
}

export async function assignInvestigator(reportId: string) {
  await updateReportStatus(reportId, {
    status: 'under_investigation',
    investigator_assigned: true,
  });
}

export async function resolveReport(reportId: string) {
  await updateReportStatus(reportId, {
    status: 'resolved',
    resolved_at: new Date().toISOString(),
    investigator_assigned: true,
  });
}
