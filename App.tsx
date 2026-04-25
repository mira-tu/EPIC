import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  assignInvestigator,
  createReport,
  fetchProfile,
  fetchReportDetail,
  forwardReport,
  getCurrentSession,
  listAnnouncements,
  listReports,
  resolveReport,
  sendMessage,
  signInWithPassword,
  signOutCurrentUser,
  signUpUser,
  subscribeToAuthChanges,
  verifyReport,
} from './src/lib/api';
import {
  formatDateLabel,
  formatDisplayDateTime,
  formatTimeLabel,
  getNextStepCopy,
  getPriorityAccent,
  getStatusMeta,
  getTimelineSteps,
} from './src/lib/format';
import { hasSupabaseEnv } from './src/lib/supabase';
import { faqItems, reportTypeOptions, safetyTips } from './src/data';
import type {
  Announcement,
  AppTab,
  EvidenceDraft,
  Profile,
  ReportDetail,
  ReportDraft,
  ReportListItem,
  Role,
} from './src/types';

type AuthView = 'welcome' | 'signin' | 'signup';
type NoticeTone = 'info' | 'success' | 'warning';

const colors = {
  background: '#F3F6FB',
  surface: '#FFFFFF',
  border: '#D9E3F1',
  text: '#111827',
  textMuted: '#6B7280',
  primary: '#2F62E8',
  primaryDark: '#2544A3',
  primarySoft: '#DDE8FF',
  successSoft: '#DCFCE7',
  successText: '#059669',
  warningSoft: '#FEF3C7',
  warningText: '#B45309',
  danger: '#EF4444',
  dangerSoft: '#FDE8E8',
  admin: '#221C58',
  staffSurface: '#EEF4FF',
  shadow: 'rgba(31, 41, 55, 0.08)',
  infoSoft: '#EAF2FF',
};

const navItems: { key: AppTab; label: string; icon: string }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline' },
  { key: 'reports', label: 'Reports', icon: 'document-text-outline' },
  { key: 'messages', label: 'Messages', icon: 'chatbubble-ellipses-outline' },
  { key: 'guide', label: 'Guide', icon: 'help-buoy-outline' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline' },
];

const roleNames: Record<Role, string> = {
  user: 'User',
  staff: 'Barangay Staff',
  admin: 'ACG Admin',
};

function createReportDraft(): ReportDraft {
  return {
    type: 'Phishing',
    description: '',
    occurredAt: new Date().toISOString(),
    evidence: [],
  };
}

function getFriendlyError(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}

function AppButton({
  label,
  onPress,
  tone = 'primary',
  icon,
  disabled = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'soft' | 'secondary' | 'danger';
  icon?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const palette = {
    primary: {
      backgroundColor: colors.primary,
      textColor: '#FFFFFF',
      borderColor: colors.primary,
    },
    soft: {
      backgroundColor: colors.primarySoft,
      textColor: colors.primaryDark,
      borderColor: colors.primarySoft,
    },
    secondary: {
      backgroundColor: colors.surface,
      textColor: colors.text,
      borderColor: colors.border,
    },
    danger: {
      backgroundColor: colors.dangerSoft,
      textColor: colors.danger,
      borderColor: '#FBCACA',
    },
  }[tone];

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: disabled ? '#E5E7EB' : palette.backgroundColor,
          borderColor: disabled ? '#E5E7EB' : palette.borderColor,
        },
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      {icon ? (
        <Ionicons
          color={disabled ? colors.textMuted : palette.textColor}
          name={icon as never}
          size={16}
          style={styles.buttonIcon}
        />
      ) : null}
      <Text
        style={[
          styles.buttonText,
          compact && styles.buttonTextCompact,
          { color: disabled ? colors.textMuted : palette.textColor },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  secureTextEntry = false,
  keyboardType = 'default',
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  editable?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        editable={editable}
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        secureTextEntry={secureTextEntry}
        style={[styles.input, multiline && styles.inputMultiline, !editable && styles.inputReadonly]}
        textAlignVertical={multiline ? 'top' : 'center'}
        value={value}
      />
    </View>
  );
}

function MetricCard({
  icon,
  value,
  label,
}: {
  icon: string;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.metricCard}>
      <Ionicons color={colors.primary} name={icon as never} size={24} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function NoticeBanner({
  text,
  tone,
  onDismiss,
}: {
  text: string;
  tone: NoticeTone;
  onDismiss: () => void;
}) {
  const palette =
    tone === 'success'
      ? {
          backgroundColor: colors.successSoft,
          color: colors.successText,
          icon: 'checkmark-circle',
        }
      : tone === 'warning'
        ? {
            backgroundColor: colors.warningSoft,
            color: colors.warningText,
            icon: 'alert-circle',
          }
        : {
            backgroundColor: colors.infoSoft,
            color: colors.primaryDark,
            icon: 'information-circle',
          };

  return (
    <View style={[styles.noticeBanner, { backgroundColor: palette.backgroundColor }]}>
      <Ionicons color={palette.color} name={palette.icon as never} size={18} />
      <Text style={[styles.noticeText, { color: palette.color }]}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={onDismiss}>
        <Ionicons color={palette.color} name="close" size={18} />
      </Pressable>
    </View>
  );
}

function BottomNav({
  activeTab,
  onChange,
}: {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}) {
  return (
    <View style={styles.navBar}>
      {navItems.map((item) => {
        const active = item.key === activeTab;
        return (
          <Pressable
            accessibilityRole="button"
            key={item.key}
            onPress={() => onChange(item.key)}
            style={styles.navItem}
          >
            <View style={[styles.navIconWrap, active && styles.navIconWrapActive]}>
              <Ionicons
                color={active ? colors.primary : '#64748B'}
                name={item.icon as never}
                size={20}
              />
            </View>
            <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function App() {
  const [authView, setAuthView] = useState<AuthView>('welcome');
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [selectedReportDetail, setSelectedReportDetail] = useState<ReportDetail | null>(null);
  const [booting, setBooting] = useState(true);
  const [screenLoading, setScreenLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [actingOnReportId, setActingOnReportId] = useState<string | null>(null);
  const [signInForm, setSignInForm] = useState({
    email: '',
    password: '',
  });
  const [signUpForm, setSignUpForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    barangay: 'Barangay 123',
    password: '',
  });
  const [reportDraft, setReportDraft] = useState<ReportDraft>(createReportDraft());
  const [messageDraft, setMessageDraft] = useState('');
  const [notice, setNotice] = useState<{
    text: string;
    tone: NoticeTone;
  } | null>(hasSupabaseEnv ? null : {
    text: 'Add your Supabase URL and publishable key to .env, then run the schema before testing the live app.',
    tone: 'info',
  });
  const [preferences, setPreferences] = useState({
    pushNotifications: true,
    emailAlerts: true,
  });

  const selectedReportSummary =
    reports.find((report) => report.id === selectedReportId) ?? reports[0] ?? null;
  const selectedReport = selectedReportDetail ?? selectedReportSummary;

  const activeCount = reports.filter((report) => report.status !== 'resolved').length;
  const resolvedCount = reports.filter((report) => report.status === 'resolved').length;
  const pendingCount = reports.filter(
    (report) => report.status === 'submitted' || report.status === 'verified'
  ).length;
  const underReviewCount = reports.filter(
    (report) =>
      report.status === 'forwarded' || report.status === 'under_investigation'
  ).length;
  const homeReports = reports.slice(0, 3);

  async function refreshAppData(preferredReportId?: string) {
    if (!sessionUserId) {
      return;
    }

    setScreenLoading(true);

    try {
      const [announcementRows, reportRows] = await Promise.all([
        listAnnouncements(),
        listReports(),
      ]);

      setAnnouncements(announcementRows);
      setReports(reportRows);

      const nextReportId =
        preferredReportId && reportRows.some((report) => report.id === preferredReportId)
          ? preferredReportId
          : selectedReportId && reportRows.some((report) => report.id === selectedReportId)
            ? selectedReportId
            : reportRows[0]?.id ?? '';

      setSelectedReportId(nextReportId);
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setScreenLoading(false);
    }
  }

  async function loadSelectedReport(reportId: string) {
    if (!reportId) {
      setSelectedReportDetail(null);
      return;
    }

    setSelectedReportDetail(null);
    setDetailLoading(true);

    try {
      const detail = await fetchReportDetail(reportId);
      setSelectedReportDetail(detail);
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    if (!hasSupabaseEnv) {
      setBooting(false);
      return () => {
        active = false;
      };
    }

    const initialize = async () => {
      try {
        const session = await getCurrentSession();

        if (!active) {
          return;
        }

        if (!session?.user?.id) {
          setSessionUserId(null);
          setProfile(null);
          setBooting(false);
          return;
        }

        setSessionUserId(session.user.id);
        const currentProfile = await fetchProfile(session.user.id);

        if (!active) {
          return;
        }

        setProfile(currentProfile);

        if (!currentProfile) {
          setNotice({
            text: 'Signed in successfully, but no profile row was found. Run supabase/schema.sql and try again.',
            tone: 'warning',
          });
        }
      } catch (error) {
        if (!active) {
          return;
        }

        setNotice({
          text: getFriendlyError(error),
          tone: 'warning',
        });
      } finally {
        if (active) {
          setBooting(false);
        }
      }
    };

    void initialize();

    const subscription = subscribeToAuthChanges((session) => {
      if (!active) {
        return;
      }

      if (!session?.user?.id) {
        setSessionUserId(null);
        setProfile(null);
        setReports([]);
        setAnnouncements([]);
        setSelectedReportId('');
        setSelectedReportDetail(null);
        setBooting(false);
        return;
      }

      setSessionUserId(session.user.id);

      void fetchProfile(session.user.id)
        .then((currentProfile) => {
          if (!active) {
            return;
          }

          setProfile(currentProfile);
        })
        .catch((error) => {
          if (!active) {
            return;
          }

          setNotice({
            text: getFriendlyError(error),
            tone: 'warning',
          });
        })
        .finally(() => {
          if (active) {
            setBooting(false);
          }
        });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!sessionUserId || !profile) {
      return;
    }

    void refreshAppData();
  }, [sessionUserId, profile]);

  useEffect(() => {
    if (!selectedReportId) {
      setSelectedReportDetail(null);
      return;
    }

    void loadSelectedReport(selectedReportId);
  }, [selectedReportId]);

  const handleSignIn = async () => {
    if (!signInForm.email.trim() || !signInForm.password.trim()) {
      setNotice({
        text: 'Enter both email and password before signing in.',
        tone: 'warning',
      });
      return;
    }

    setAuthBusy(true);

    try {
      await signInWithPassword(signInForm.email.trim(), signInForm.password.trim());
      setActiveTab('home');
      setMessageDraft('');
      setNotice({
        text: 'Signed in successfully.',
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUp = async () => {
    if (
      !signUpForm.fullName.trim() ||
      !signUpForm.email.trim() ||
      !signUpForm.mobile.trim() ||
      !signUpForm.barangay.trim() ||
      !signUpForm.password.trim()
    ) {
      setNotice({
        text: 'Complete every account field before creating a ClickSmart account.',
        tone: 'warning',
      });
      return;
    }

    setAuthBusy(true);

    try {
      const result = await signUpUser({
        email: signUpForm.email.trim(),
        password: signUpForm.password.trim(),
        fullName: signUpForm.fullName.trim(),
        mobile: signUpForm.mobile.trim(),
        barangay: signUpForm.barangay.trim(),
      });

      setSignInForm({
        email: signUpForm.email.trim(),
        password: signUpForm.password.trim(),
      });
      setSignUpForm({
        fullName: '',
        email: '',
        mobile: '',
        barangay: 'Barangay 123',
        password: '',
      });
      setAuthView('signin');

      setNotice({
        text: result.session
          ? 'Account created. You are signed in and can start reporting scams.'
          : 'Account created. Check your email for the confirmation link, then sign in.',
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOutCurrentUser();
      setAuthView('welcome');
      setActiveTab('home');
      setReportDraft(createReportDraft());
      setMessageDraft('');
      setNotice({
        text: 'Signed out successfully.',
        tone: 'info',
      });
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    }
  };

  const handlePickEvidence = async () => {
    if (Platform.OS !== 'web') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setNotice({
          text: 'Media library access is required to attach evidence screenshots.',
          tone: 'warning',
        });
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (result.canceled) {
      return;
    }

    const nextEvidence: EvidenceDraft[] = result.assets.map((asset, index) => ({
      uri: asset.uri,
      fileName: asset.fileName ?? `evidence-${Date.now()}-${index}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
    }));

    const mergedEvidence = [...reportDraft.evidence, ...nextEvidence].slice(0, 5);
    setReportDraft((current) => ({
      ...current,
      evidence: mergedEvidence,
    }));
    setNotice({
      text: `${mergedEvidence.length} evidence image${mergedEvidence.length > 1 ? 's' : ''} ready for upload.`,
      tone: 'success',
    });
  };

  const handleRemoveEvidence = (uri: string) => {
    setReportDraft((current) => ({
      ...current,
      evidence: current.evidence.filter((item) => item.uri !== uri),
    }));
  };

  const handleSubmitReport = async () => {
    if (!profile || profile.role !== 'user') {
      return;
    }

    if (!reportDraft.description.trim()) {
      setNotice({
        text: 'Add a short description of the suspicious activity before submitting.',
        tone: 'warning',
      });
      return;
    }

    setSavingReport(true);

    try {
      const result = await createReport(profile, reportDraft);
      setReportDraft(createReportDraft());
      setActiveTab('reports');
      await refreshAppData(result.report.id);
      setSelectedReportId(result.report.id);
      setNotice({
        text:
          result.failedCount > 0
            ? `Report submitted. ${result.uploadedCount} evidence file(s) uploaded and ${result.failedCount} failed.`
            : `Report submitted successfully. Tracking code: ${result.report.trackingCode}.`,
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setSavingReport(false);
    }
  };

  const runReportAction = async (
    reportId: string,
    action: () => Promise<void>,
    successMessage: string
  ) => {
    setActingOnReportId(reportId);

    try {
      await action();
      await refreshAppData(reportId);
      await loadSelectedReport(reportId);
      setNotice({
        text: successMessage,
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setActingOnReportId(null);
    }
  };

  const handleSendMessage = async () => {
    if (!profile || !selectedReportDetail || !messageDraft.trim()) {
      return;
    }

    setSendingMessage(true);

    try {
      await sendMessage({
        reportId: selectedReportDetail.id,
        profile,
        body: messageDraft.trim(),
      });
      setMessageDraft('');
      await loadSelectedReport(selectedReportDetail.id);
    } catch (error) {
      setNotice({
        text: getFriendlyError(error),
        tone: 'warning',
      });
    } finally {
      setSendingMessage(false);
    }
  };

  const renderReportCard = (report: ReportListItem, showActions: boolean) => {
    const status = getStatusMeta(report.status);
    const busy = actingOnReportId === report.id;

    return (
      <View
        key={report.id}
        style={[
          styles.reportCard,
          { borderLeftColor: getPriorityAccent(report.priority), borderLeftWidth: 4 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => setSelectedReportId(report.id)}
          style={styles.reportCardMain}
        >
          <View style={styles.reportCardHeader}>
            <View style={styles.reportTitleWrap}>
              <Text style={styles.reportTitle}>{report.title}</Text>
              <Text style={styles.reportMeta}>
                {report.reporterName} - {formatDisplayDateTime(report.createdAt)}
              </Text>
              <Text style={styles.reportTracking}>Tracking ID: {report.trackingCode}</Text>
            </View>
            <View style={[styles.statusPill, { backgroundColor: status.backgroundColor }]}>
              <Text style={[styles.statusText, { color: status.textColor }]}>{status.label}</Text>
            </View>
          </View>
          <Text numberOfLines={2} style={styles.reportDescriptionPreview}>
            {report.description}
          </Text>
        </Pressable>

        {showActions && profile ? (
          <View style={styles.actionRow}>
            {profile.role === 'staff' ? (
              <>
                <AppButton
                  compact
                  disabled={busy || report.status !== 'submitted'}
                  label={report.status === 'submitted' ? 'Verify' : 'Verified'}
                  onPress={() =>
                    runReportAction(
                      report.id,
                      () => verifyReport(report.id, profile),
                      'Report verified and moved to the next barangay review step.'
                    )
                  }
                  tone="soft"
                />
                <AppButton
                  compact
                  disabled={busy || report.status !== 'verified'}
                  label={report.status === 'forwarded' || report.status === 'under_investigation' || report.status === 'resolved' ? 'Forwarded' : 'Forward to ACG'}
                  onPress={() =>
                    runReportAction(
                      report.id,
                      () => forwardReport(report.id, profile),
                      'Report forwarded to ACG for national-level review.'
                    )
                  }
                  tone="secondary"
                />
                <AppButton
                  compact
                  label="Message"
                  onPress={() => {
                    setSelectedReportId(report.id);
                    setActiveTab('messages');
                  }}
                  tone="secondary"
                />
              </>
            ) : profile.role === 'admin' ? (
              <>
                <AppButton
                  compact
                  disabled={busy || report.status !== 'forwarded' || report.investigatorAssigned}
                  label={report.investigatorAssigned ? 'Assigned' : 'Assign Investigator'}
                  onPress={() =>
                    runReportAction(
                      report.id,
                      () => assignInvestigator(report.id),
                      'Investigator assigned successfully.'
                    )
                  }
                  tone="soft"
                />
                <AppButton
                  compact
                  disabled={
                    busy ||
                    !(
                      report.status === 'forwarded' ||
                      report.status === 'under_investigation'
                    )
                  }
                  label={report.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                  onPress={() =>
                    runReportAction(
                      report.id,
                      () => resolveReport(report.id),
                      'Case marked as resolved.'
                    )
                  }
                  tone="secondary"
                />
                <AppButton
                  compact
                  label="Message"
                  onPress={() => {
                    setSelectedReportId(report.id);
                    setActiveTab('messages');
                  }}
                  tone="secondary"
                />
              </>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  const renderTimeline = (report: ReportListItem) => {
    const steps = getTimelineSteps(report);
    const completedStepIndex =
      report.status === 'submitted'
        ? 0
        : report.status === 'verified'
          ? 1
          : report.status === 'forwarded' || report.status === 'under_investigation'
            ? 2
            : 3;

    return (
      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Report Timeline</Text>
        <Text style={styles.sectionSubtitle}>Tracking ID {report.trackingCode}</Text>
        <View style={styles.timelineProgressTrack}>
          <View
            style={[
              styles.timelineProgressFill,
              { width: `${((completedStepIndex + 1) / steps.length) * 100}%` },
            ]}
          />
        </View>
        <View style={styles.timelineList}>
          {steps.map((step, index) => (
            <View key={step.title} style={styles.timelineItem}>
              <View
                style={[
                  styles.timelineDot,
                  index <= completedStepIndex && styles.timelineDotDone,
                ]}
              >
                {index <= completedStepIndex ? (
                  <Ionicons color="#FFFFFF" name="checkmark" size={14} />
                ) : (
                  <View style={styles.timelineDotInner} />
                )}
              </View>
              <View style={styles.timelineCopy}>
                <Text style={styles.timelineTitle}>{step.title}</Text>
                <Text style={styles.timelineDetail}>{step.detail}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.nextStepCard}>
          <Text style={styles.nextStepTitle}>Next Step</Text>
          <Text style={styles.nextStepText}>{getNextStepCopy(report)}</Text>
        </View>

        {selectedReportDetail?.events?.length ? (
          <View style={styles.historyWrap}>
            <Text style={styles.sectionTitle}>Case History</Text>
            {selectedReportDetail.events.map((event) => (
              <View key={event.id} style={styles.historyCard}>
                <Text style={styles.historyTitle}>{event.title}</Text>
                <Text style={styles.cardText}>{event.detail}</Text>
                <Text style={styles.infoMeta}>{formatDisplayDateTime(event.createdAt)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  const renderEvidenceSection = () => {
    if (!selectedReportDetail?.evidence?.length) {
      return null;
    }

    return (
      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Evidence</Text>
        <View style={styles.evidenceGrid}>
          {selectedReportDetail.evidence.map((item) => (
            <View key={item.id} style={styles.networkEvidenceCard}>
              {item.signedUrl ? (
                <Image source={{ uri: item.signedUrl }} style={styles.evidenceThumbLarge} />
              ) : (
                <View style={[styles.evidenceThumbLarge, styles.evidenceThumbFallback]}>
                  <Ionicons color={colors.textMuted} name="image-outline" size={24} />
                </View>
              )}
              <Text numberOfLines={1} style={styles.evidenceName}>
                {item.fileName}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderSetupScreen = () => (
    <View style={styles.authContainer}>
      <View style={[styles.heroCard, { backgroundColor: colors.primary }]}>
        <View style={styles.heroIcon}>
          <Ionicons color="#FFFFFF" name="server-outline" size={36} />
        </View>
        <Text style={styles.heroTitle}>Connect ClickSmart</Text>
        <Text style={styles.heroSubtitle}>
          The live app is ready for Supabase. Add your project credentials and run the schema to finish setup.
        </Text>
      </View>

      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Setup Checklist</Text>
        {[
          'Create a Supabase project.',
          'Run supabase/schema.sql in the SQL editor.',
          'Copy .env.example to .env and paste your URL and publishable key.',
          'Create staff and admin accounts in Auth, then promote their roles.',
        ].map((step) => (
          <View key={step} style={styles.setupStep}>
            <Ionicons color={colors.primary} name="checkmark-circle" size={18} />
            <Text style={styles.setupStepText}>{step}</Text>
          </View>
        ))}
        <Text style={styles.authHelper}>
          Files added for this setup: `supabase/schema.sql`, `.env.example`, and `SUPABASE_SETUP.md`.
        </Text>
      </View>
    </View>
  );

  const renderWelcome = () => (
    <View style={styles.authContainer}>
      <View style={[styles.heroCard, { backgroundColor: colors.primary }]}>
        <View style={styles.heroIcon}>
          <Ionicons color="#FFFFFF" name="shield-checkmark" size={40} />
        </View>
        <Text style={styles.heroTitle}>ClickSmart</Text>
        <Text style={styles.heroSubtitle}>Scam Awareness and Reporting Platform</Text>
        {[
          'Create real reports backed by Supabase',
          'Track case progress from barangay review to resolution',
          'Send messages between residents, staff, and ACG',
        ].map((item) => (
          <View key={item} style={styles.heroBullet}>
            <Ionicons color="#FFFFFF" name="checkmark-circle" size={18} />
            <Text style={styles.heroBulletText}>{item}</Text>
          </View>
        ))}
      </View>

      <View style={styles.panelCard}>
        <Text style={styles.authTitle}>Real account access</Text>
        <Text style={styles.authSubtitle}>
          Sign in with an existing account or create a new community user account.
        </Text>
        <AppButton label="Sign In" onPress={() => setAuthView('signin')} />
        <AppButton label="Create Account" onPress={() => setAuthView('signup')} tone="secondary" />
        <Text style={styles.authHelper}>
          Note: public sign-up creates `User` accounts only. Staff and Admin accounts should be created from the Supabase dashboard.
        </Text>
      </View>
    </View>
  );

  const renderSignIn = () => (
    <View style={styles.authContainer}>
      <View style={[styles.panelCard, styles.authCard]}>
        <Text style={styles.authTitle}>Welcome back</Text>
        <Text style={styles.authSubtitle}>Sign in to your ClickSmart account.</Text>
        <InputField
          keyboardType="email-address"
          label="Email"
          onChangeText={(value) => setSignInForm((current) => ({ ...current, email: value }))}
          placeholder="user@example.com"
          value={signInForm.email}
        />
        <InputField
          label="Password"
          onChangeText={(value) => setSignInForm((current) => ({ ...current, password: value }))}
          placeholder="Enter your password"
          secureTextEntry
          value={signInForm.password}
        />
        <AppButton
          disabled={authBusy}
          label={authBusy ? 'Signing In...' : 'Sign In'}
          onPress={handleSignIn}
        />
        <Pressable accessibilityRole="button" onPress={() => setAuthView('signup')}>
          <Text style={styles.authLink}>Need an account? Create one.</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setAuthView('welcome')}>
          <Text style={styles.authBack}>Back to intro</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderSignUp = () => (
    <View style={styles.authContainer}>
      <View style={[styles.panelCard, styles.authCard]}>
        <Text style={styles.authTitle}>Create account</Text>
        <Text style={styles.authSubtitle}>
          Join the community reporting network as a resident user.
        </Text>
        <InputField
          label="Full Name"
          onChangeText={(value) => setSignUpForm((current) => ({ ...current, fullName: value }))}
          placeholder="Juan Dela Cruz"
          value={signUpForm.fullName}
        />
        <InputField
          keyboardType="email-address"
          label="Email"
          onChangeText={(value) => setSignUpForm((current) => ({ ...current, email: value }))}
          placeholder="juan@example.com"
          value={signUpForm.email}
        />
        <InputField
          keyboardType="phone-pad"
          label="Mobile Number"
          onChangeText={(value) => setSignUpForm((current) => ({ ...current, mobile: value }))}
          placeholder="+63 912 345 6789"
          value={signUpForm.mobile}
        />
        <InputField
          label="Barangay"
          onChangeText={(value) => setSignUpForm((current) => ({ ...current, barangay: value }))}
          placeholder="Barangay 123"
          value={signUpForm.barangay}
        />
        <InputField
          label="Password"
          onChangeText={(value) => setSignUpForm((current) => ({ ...current, password: value }))}
          placeholder="Create a password"
          secureTextEntry
          value={signUpForm.password}
        />
        <AppButton
          disabled={authBusy}
          label={authBusy ? 'Creating Account...' : 'Sign Up'}
          onPress={handleSignUp}
        />
        <Pressable accessibilityRole="button" onPress={() => setAuthView('signin')}>
          <Text style={styles.authLink}>Already have an account? Sign in.</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setAuthView('welcome')}>
          <Text style={styles.authBack}>Back to intro</Text>
        </Pressable>
      </View>
    </View>
  );

  const renderUserHome = (currentProfile: Profile) => (
    <>
      <View style={[styles.headerBanner, { backgroundColor: colors.primary }]}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={styles.headerTitle}>ClickSmart</Text>
            <Text style={styles.headerSubtitle}>
              Welcome back, {currentProfile.fullName.split(' ')[0]}!
            </Text>
          </View>
          <View style={styles.avatarCircle}>
            <Ionicons color={colors.primaryDark} name="person" size={20} />
          </View>
        </View>
        <View style={styles.roleBadgeInline}>
          <Text style={styles.roleBadgeInlineText}>User</Text>
        </View>
      </View>

      <View style={styles.metricRow}>
        <MetricCard icon="bar-chart-outline" label="Active Reports" value={String(activeCount)} />
        <MetricCard icon="checkmark-done-outline" label="Resolved" value={String(resolvedCount)} />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setActiveTab('reports')}
        style={styles.ctaCard}
      >
        <Text style={styles.ctaTitle}>Report a Scam</Text>
        <Text style={styles.ctaText}>File a live report with details and screenshots.</Text>
        <View style={styles.ctaChip}>
          <Text style={styles.ctaChipText}>+ New Report</Text>
        </View>
      </Pressable>

      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Awareness Updates</Text>
        {announcements.length > 0 ? (
          announcements.map((item) => (
            <View key={item.id} style={styles.infoCard}>
              <View style={styles.infoCardHeader}>
                <Text style={styles.infoCardTitle}>{item.title}</Text>
                <View style={styles.tagPill}>
                  <Text style={styles.tagPillText}>{item.tag}</Text>
                </View>
              </View>
              <Text style={styles.cardText}>{item.body}</Text>
              <Text style={styles.infoMeta}>{formatDateLabel(item.createdAt)}</Text>
            </View>
          ))
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.cardText}>
              No announcements yet. Seed or add rows to `public.announcements` in Supabase.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Recent Reports</Text>
        {homeReports.length > 0 ? (
          homeReports.map((report) => renderReportCard(report, false))
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.cardText}>
              No reports yet. Submit your first report from the Reports tab.
            </Text>
          </View>
        )}
      </View>
    </>
  );

  const renderStaffHome = (currentProfile: Profile) => (
    <>
      <View style={[styles.headerBanner, { backgroundColor: colors.staffSurface }]}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={[styles.headerTitle, { color: colors.primaryDark }]}>Barangay Dashboard</Text>
            <Text style={[styles.headerSubtitle, { color: colors.primaryDark }]}>
              {currentProfile.barangay} - Pending reports: {pendingCount}
            </Text>
          </View>
          <View style={[styles.roleBadgeInline, styles.roleBadgeStaff]}>
            <Text style={[styles.roleBadgeInlineText, { color: '#166534' }]}>Staff</Text>
          </View>
        </View>
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Reports Assigned to Your Barangay</Text>
        {reports.length > 0 ? (
          reports.map((report) => renderReportCard(report, true))
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.cardText}>No reports are currently visible for your barangay.</Text>
          </View>
        )}
      </View>
    </>
  );

  const renderAdminHome = () => {
    const priorityCases = reports
      .filter((report) => report.priority === 'high')
      .slice(0, 4);

    return (
      <>
        <View style={[styles.headerBanner, { backgroundColor: colors.admin }]}>
          <View style={styles.headerTopRow}>
            <View>
              <Text style={styles.headerTitle}>ACG Admin</Text>
              <Text style={styles.headerSubtitle}>
                National Level - {underReviewCount} active investigations
              </Text>
            </View>
            <View style={[styles.roleBadgeInline, { backgroundColor: '#6D4AFF' }]}>
              <Text style={styles.roleBadgeInlineText}>Anti-Cybercrime</Text>
            </View>
          </View>
        </View>

        <View style={styles.metricRow}>
          <MetricCard icon="folder-open-outline" label="Total Cases" value={String(reports.length)} />
          <MetricCard icon="search-outline" label="Under Review" value={String(underReviewCount)} />
          <MetricCard icon="checkmark-circle-outline" label="Resolved" value={String(resolvedCount)} />
        </View>

        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Priority Cases</Text>
          {priorityCases.length > 0 ? (
            priorityCases.map((report) => renderReportCard(report, true))
          ) : (
            <View style={styles.infoCard}>
              <Text style={styles.cardText}>No high-priority reports are active right now.</Text>
            </View>
          )}
        </View>
      </>
    );
  };

  const renderReportsScreen = () => {
    if (!profile) {
      return null;
    }

    if (profile.role === 'user') {
      return (
        <>
          <View style={styles.panelCard}>
            <Text style={styles.sectionTitle}>File a Report</Text>
            <Text style={styles.sectionSubtitle}>
              Submit a live scam report and upload screenshots to the secure evidence bucket.
            </Text>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>Type of Scam</Text>
              <View style={styles.optionRow}>
                {reportTypeOptions.map((type) => {
                  const active = reportDraft.type === type;
                  return (
                    <Pressable
                      key={type}
                      onPress={() => setReportDraft((current) => ({ ...current, type }))}
                      style={[styles.optionChip, active && styles.optionChipActive]}
                    >
                      <Text style={[styles.optionText, active && styles.optionTextActive]}>{type}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <InputField
              editable={false}
              label="Date & Time"
              value={formatDisplayDateTime(reportDraft.occurredAt)}
            />
            <InputField
              label="Description"
              multiline
              onChangeText={(value) => setReportDraft((current) => ({ ...current, description: value }))}
              placeholder="Describe what happened, who contacted you, and what made it suspicious."
              value={reportDraft.description}
            />

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>Upload Evidence (Photos / Screenshots)</Text>
              <Pressable
                accessibilityRole="button"
                onPress={handlePickEvidence}
                style={styles.uploadCard}
              >
                <Ionicons color={colors.primary} name="camera-outline" size={28} />
                <Text style={styles.uploadTitle}>Tap to add photos</Text>
                <Text style={styles.uploadSubtitle}>Up to 5 images</Text>
              </Pressable>

              {reportDraft.evidence.length > 0 ? (
                <View style={styles.evidenceGrid}>
                  {reportDraft.evidence.map((item) => (
                    <View key={item.uri} style={styles.evidenceThumbWrap}>
                      <Image source={{ uri: item.uri }} style={styles.evidenceThumb} />
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleRemoveEvidence(item.uri)}
                        style={styles.removeThumbButton}
                      >
                        <Ionicons color="#FFFFFF" name="close" size={14} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            <AppButton
              disabled={savingReport}
              icon="send-outline"
              label={savingReport ? 'Submitting...' : 'Submit Report'}
              onPress={handleSubmitReport}
            />
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>My Reports</Text>
            {reports.length > 0 ? (
              reports.map((report) => renderReportCard(report, false))
            ) : (
              <View style={styles.infoCard}>
                <Text style={styles.cardText}>
                  No reports yet. When you submit one, its tracking timeline will appear here.
                </Text>
              </View>
            )}
          </View>

          {selectedReport ? renderTimeline(selectedReport) : null}
          {renderEvidenceSection()}
        </>
      );
    }

    return (
      <>
        <View style={styles.panelCard}>
          <Text style={styles.sectionTitle}>
            {profile.role === 'staff' ? 'Assigned Reports' : 'Case Management'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            {profile.role === 'staff'
              ? 'Verify reports, forward qualified cases, and keep reporters informed.'
              : 'Review escalated cases, assign investigators, and close resolved incidents.'}
          </Text>
        </View>

        <View style={styles.sectionBlock}>
          {reports.length > 0 ? (
            reports.map((report) => renderReportCard(report, true))
          ) : (
            <View style={styles.infoCard}>
              <Text style={styles.cardText}>No cases are available right now.</Text>
            </View>
          )}
        </View>

        {selectedReport ? (
          <>
            <View style={styles.panelCard}>
              <Text style={styles.sectionTitle}>Selected Case</Text>
              <Text style={styles.detailHeading}>{selectedReport.title}</Text>
              <Text style={styles.detailMeta}>
                Reporter: {selectedReport.reporterName} - Barangay: {selectedReport.barangay}
              </Text>
              <Text style={styles.cardText}>{selectedReport.description}</Text>
              <View style={styles.detailGrid}>
                <View style={styles.detailStat}>
                  <Text style={styles.detailStatLabel}>Occurred</Text>
                  <Text style={styles.detailStatValue}>{formatDisplayDateTime(selectedReport.occurredAt)}</Text>
                </View>
                <View style={styles.detailStat}>
                  <Text style={styles.detailStatLabel}>Assigned Staff</Text>
                  <Text style={styles.detailStatValue}>{selectedReport.assignedStaffName ?? 'Unassigned'}</Text>
                </View>
              </View>
            </View>

            {renderTimeline(selectedReport)}
            {renderEvidenceSection()}
          </>
        ) : null}
      </>
    );
  };

  const renderMessagesScreen = () => {
    if (!profile) {
      return null;
    }

    if (!selectedReportDetail) {
      return (
        <View style={styles.panelCard}>
          <Text style={styles.sectionTitle}>Messages</Text>
          <Text style={styles.cardText}>Select a report first to open its conversation thread.</Text>
        </View>
      );
    }

    const counterpart =
      profile.role === 'user'
        ? 'Barangay & ACG Support'
        : profile.role === 'staff'
          ? 'Resident Updates'
          : 'Barangay Coordination';

    return (
      <>
        <View style={[styles.panelCard, styles.messageHeaderCard]}>
          <Text style={[styles.sectionTitle, { color: '#FFFFFF' }]}>Messages</Text>
          <Text style={[styles.sectionSubtitle, { color: '#DCE5FF' }]}>
            {counterpart} - {selectedReportDetail.trackingCode}
          </Text>
        </View>

        <View style={styles.panelCard}>
          {selectedReportDetail.messages.length > 0 ? (
            selectedReportDetail.messages.map((message) => {
              const own = message.senderRole === profile.role && message.senderName === profile.fullName;
              return (
                <View
                  key={message.id}
                  style={[
                    styles.messageBubble,
                    own ? styles.messageBubbleOwn : styles.messageBubbleOther,
                  ]}
                >
                  <Text style={[styles.messageAuthor, own && styles.messageAuthorOwn]}>
                    {own ? 'You' : message.senderLabel}
                  </Text>
                  <Text style={[styles.messageBody, own && styles.messageBodyOwn]}>{message.body}</Text>
                  <Text style={[styles.messageTime, own && styles.messageTimeOwn]}>
                    {formatTimeLabel(message.createdAt)}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.cardText}>No messages yet on this report.</Text>
          )}
        </View>

        <View style={styles.messageComposer}>
          <TextInput
            onChangeText={setMessageDraft}
            placeholder="Type a message..."
            placeholderTextColor="#94A3B8"
            style={styles.messageInput}
            value={messageDraft}
          />
          <Pressable
            accessibilityRole="button"
            disabled={sendingMessage}
            onPress={handleSendMessage}
            style={[styles.sendButton, sendingMessage && styles.sendButtonDisabled]}
          >
            <Ionicons color="#FFFFFF" name="send" size={18} />
          </Pressable>
        </View>
      </>
    );
  };

  const renderGuideScreen = () => (
    <>
      <View style={[styles.headerBanner, { backgroundColor: colors.primaryDark }]}>
        <Text style={styles.headerTitle}>Guidelines & FAQs</Text>
        <Text style={styles.headerSubtitle}>How to use ClickSmart and stay safe online.</Text>
      </View>

      <View style={styles.sectionBlock}>
        {faqItems.map((item) => (
          <View key={item.id} style={styles.infoCard}>
            <View style={styles.faqHeader}>
              <Ionicons color={colors.danger} name="pin" size={16} />
              <Text style={styles.faqQuestion}>{item.question}</Text>
            </View>
            <Text style={styles.cardText}>{item.answer}</Text>
          </View>
        ))}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Safety Habits</Text>
        {safetyTips.map((item) => (
          <View key={item.id} style={styles.infoCard}>
            <Text style={styles.infoCardTitle}>{item.title}</Text>
            <Text style={styles.cardText}>{item.body}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.infoCard, styles.emergencyCard]}>
        <Text style={styles.infoCardTitle}>Emergency?</Text>
        <Text style={styles.cardText}>Call ACG Hotline: (02) 8523-1234 or dial 911 for urgent threats.</Text>
      </View>
    </>
  );

  const renderSettingsScreen = () => (
    <>
      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Settings</Text>
        <Text style={styles.sectionSubtitle}>Manage your account, preferences, and support access.</Text>
      </View>

      {profile ? (
        <View style={styles.panelCard}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Profile Name</Text>
            <Text style={styles.settingValue}>{profile.fullName}</Text>
          </View>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Email</Text>
            <Text style={styles.settingValue}>{profile.email}</Text>
          </View>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Role</Text>
            <Text style={styles.settingValue}>{roleNames[profile.role]}</Text>
          </View>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Barangay</Text>
            <Text style={styles.settingValue}>{profile.barangay}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <View style={styles.switchRow}>
          <Text style={styles.settingLabel}>Push Notifications</Text>
          <Switch
            onValueChange={(value) => setPreferences((current) => ({ ...current, pushNotifications: value }))}
            thumbColor="#FFFFFF"
            trackColor={{ false: '#CBD5E1', true: '#8FB2FF' }}
            value={preferences.pushNotifications}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.settingLabel}>Email Alerts</Text>
          <Switch
            onValueChange={(value) => setPreferences((current) => ({ ...current, emailAlerts: value }))}
            thumbColor="#FFFFFF"
            trackColor={{ false: '#CBD5E1', true: '#8FB2FF' }}
            value={preferences.emailAlerts}
          />
        </View>
      </View>

      <View style={styles.panelCard}>
        <Text style={styles.sectionTitle}>Support</Text>
        <View style={styles.settingCard}>
          <Text style={styles.infoCardTitle}>Help Center</Text>
          <Text style={styles.cardText}>Review FAQs, safety reminders, and emergency contacts in the Guide tab.</Text>
        </View>
        <View style={styles.settingCard}>
          <Text style={styles.infoCardTitle}>Database Status</Text>
          <Text style={styles.cardText}>
            {hasSupabaseEnv
              ? 'Supabase environment variables are configured.'
              : 'Supabase environment variables are still missing.'}
          </Text>
        </View>
        <AppButton compact label="Refresh Data" onPress={() => refreshAppData(selectedReportId)} tone="soft" />
      </View>

      <AppButton icon="log-out-outline" label="Log Out" onPress={handleLogout} tone="danger" />
    </>
  );

  const renderAuthedContent = () => {
    if (!profile) {
      return (
        <View style={styles.panelCard}>
          <Text style={styles.sectionTitle}>Loading profile</Text>
          <Text style={styles.cardText}>
            We found an authenticated session and are waiting for the profile row to load from Supabase.
          </Text>
          <ActivityIndicator color={colors.primary} style={styles.loadingSpinner} />
        </View>
      );
    }

    if (activeTab === 'home') {
      if (profile.role === 'user') {
        return renderUserHome(profile);
      }

      if (profile.role === 'staff') {
        return renderStaffHome(profile);
      }

      return renderAdminHome();
    }

    if (activeTab === 'reports') {
      return renderReportsScreen();
    }

    if (activeTab === 'messages') {
      return renderMessagesScreen();
    }

    if (activeTab === 'guide') {
      return renderGuideScreen();
    }

    return renderSettingsScreen();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        {booting ? (
          <View style={styles.bootWrap}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.bootText}>Loading ClickSmart...</Text>
          </View>
        ) : !hasSupabaseEnv ? (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {notice ? (
              <NoticeBanner
                onDismiss={() => setNotice(null)}
                text={notice.text}
                tone={notice.tone}
              />
            ) : null}
            {renderSetupScreen()}
          </ScrollView>
        ) : sessionUserId ? (
          <View style={styles.flex}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              {notice ? (
                <NoticeBanner
                  onDismiss={() => setNotice(null)}
                  text={notice.text}
                  tone={notice.tone}
                />
              ) : null}

              {screenLoading ? (
                <View style={styles.inlineLoader}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.inlineLoaderText}>Refreshing live data...</Text>
                </View>
              ) : null}

              {detailLoading && selectedReportId ? (
                <View style={styles.inlineLoader}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.inlineLoaderText}>Loading report details...</Text>
                </View>
              ) : null}

              {renderAuthedContent()}
            </ScrollView>
            <BottomNav activeTab={activeTab} onChange={setActiveTab} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {notice ? (
              <NoticeBanner
                onDismiss={() => setNotice(null)}
                text={notice.text}
                tone={notice.tone}
              />
            ) : null}
            {authView === 'welcome'
              ? renderWelcome()
              : authView === 'signin'
                ? renderSignIn()
                : renderSignUp()}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 120,
  },
  bootWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  bootText: {
    marginTop: 14,
    color: colors.textMuted,
    fontSize: 15,
  },
  inlineLoader: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  inlineLoaderText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  loadingSpinner: {
    marginTop: 16,
  },
  authContainer: {
    gap: 16,
  },
  heroCard: {
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 32,
    justifyContent: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 6,
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 18,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '800',
    textAlign: 'center',
  },
  heroSubtitle: {
    color: '#DCE8FF',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  heroBullet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    marginBottom: 12,
  },
  heroBulletText: {
    color: '#FFFFFF',
    flex: 1,
    fontSize: 14,
  },
  panelCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 4,
  },
  authCard: {
    paddingTop: 24,
  },
  authTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.text,
  },
  authSubtitle: {
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 8,
    marginBottom: 10,
  },
  authHelper: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  authLink: {
    textAlign: 'center',
    color: colors.primary,
    fontWeight: '600',
    marginTop: 18,
  },
  authBack: {
    textAlign: 'center',
    color: colors.textMuted,
    marginTop: 12,
  },
  fieldWrap: {
    marginTop: 12,
  },
  fieldLabel: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#F8FAFD',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.text,
    fontSize: 15,
  },
  inputMultiline: {
    minHeight: 124,
  },
  inputReadonly: {
    color: colors.textMuted,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  optionChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  optionTextActive: {
    color: colors.primaryDark,
  },
  button: {
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: 12,
    paddingHorizontal: 18,
  },
  buttonCompact: {
    minHeight: 40,
    borderRadius: 14,
    marginTop: 0,
  },
  buttonPressed: {
    opacity: 0.86,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  buttonTextCompact: {
    fontSize: 13,
  },
  buttonIcon: {
    marginRight: 8,
  },
  noticeBanner: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  setupStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 14,
  },
  setupStepText: {
    flex: 1,
    color: colors.text,
    lineHeight: 20,
  },
  headerBanner: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#DCE5FF',
    marginTop: 6,
  },
  roleBadgeInline: {
    backgroundColor: '#CFE0FF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roleBadgeStaff: {
    backgroundColor: '#DCFCE7',
  },
  roleBadgeInlineText: {
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 14,
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 4,
  },
  metricValue: {
    marginTop: 10,
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
  },
  metricLabel: {
    marginTop: 4,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  ctaCard: {
    backgroundColor: colors.primary,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  ctaTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  ctaText: {
    color: '#DCE5FF',
    marginTop: 8,
    marginBottom: 14,
  },
  ctaChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ctaChipText: {
    color: colors.primary,
    fontWeight: '700',
  },
  sectionBlock: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 6,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 3,
  },
  infoCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    alignItems: 'flex-start',
  },
  infoCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
  },
  cardText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMuted,
    marginTop: 8,
  },
  infoMeta: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 10,
  },
  tagPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagPillText: {
    color: colors.primaryDark,
    fontSize: 11,
    fontWeight: '700',
  },
  reportCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 3,
  },
  reportCardMain: {
    gap: 10,
  },
  reportCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  reportTitleWrap: {
    flex: 1,
  },
  reportTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  reportMeta: {
    color: colors.textMuted,
    marginTop: 6,
    fontSize: 13,
  },
  reportTracking: {
    color: colors.primary,
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
  },
  reportDescriptionPreview: {
    color: colors.textMuted,
    lineHeight: 20,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontWeight: '700',
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  timelineProgressTrack: {
    height: 8,
    backgroundColor: '#E5EDF8',
    borderRadius: 999,
    marginTop: 20,
    overflow: 'hidden',
  },
  timelineProgressFill: {
    height: 8,
    backgroundColor: colors.primary,
    borderRadius: 999,
  },
  timelineList: {
    marginTop: 20,
    gap: 16,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  timelineDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  timelineDotDone: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  timelineDotInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
  },
  timelineCopy: {
    flex: 1,
    paddingTop: 4,
  },
  timelineTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  timelineDetail: {
    color: colors.textMuted,
    marginTop: 6,
    lineHeight: 20,
  },
  nextStepCard: {
    backgroundColor: colors.warningSoft,
    borderRadius: 20,
    padding: 16,
    marginTop: 20,
  },
  nextStepTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
  },
  nextStepText: {
    marginTop: 8,
    color: '#7C5B16',
    lineHeight: 21,
  },
  historyWrap: {
    marginTop: 22,
  },
  historyCard: {
    backgroundColor: '#F8FAFD',
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  uploadCard: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: '#88A9F8',
    borderRadius: 20,
    backgroundColor: '#FAFCFF',
    paddingVertical: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  uploadTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 10,
  },
  uploadSubtitle: {
    color: colors.textMuted,
    marginTop: 4,
  },
  evidenceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  evidenceThumbWrap: {
    position: 'relative',
  },
  evidenceThumb: {
    width: 88,
    height: 88,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
  },
  evidenceThumbLarge: {
    width: 132,
    height: 132,
    borderRadius: 18,
    backgroundColor: '#E5E7EB',
  },
  evidenceThumbFallback: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  networkEvidenceCard: {
    width: 132,
  },
  evidenceName: {
    marginTop: 8,
    color: colors.textMuted,
    fontSize: 12,
  },
  removeThumbButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(17, 24, 39, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailHeading: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
    marginTop: 16,
  },
  detailMeta: {
    color: colors.textMuted,
    marginTop: 8,
    fontSize: 13,
  },
  detailGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  detailStat: {
    flex: 1,
    backgroundColor: '#F8FAFD',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailStatLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 6,
  },
  detailStatValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  messageHeaderCard: {
    backgroundColor: colors.primaryDark,
  },
  messageBubble: {
    maxWidth: '88%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 10,
  },
  messageBubbleOwn: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  messageBubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#F3F4F6',
  },
  messageAuthor: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  messageAuthorOwn: {
    color: '#DBEAFE',
  },
  messageBody: {
    color: colors.text,
    lineHeight: 20,
  },
  messageBodyOwn: {
    color: '#FFFFFF',
  },
  messageTime: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 8,
  },
  messageTimeOwn: {
    color: '#DBEAFE',
  },
  messageComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 12,
    marginBottom: 12,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 4,
  },
  messageInput: {
    flex: 1,
    backgroundColor: '#F8FAFD',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.text,
  },
  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.6,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  faqQuestion: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
  },
  emergencyCard: {
    backgroundColor: '#E9F1FF',
    marginBottom: 16,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ECF1F8',
  },
  settingLabel: {
    color: colors.text,
    fontWeight: '600',
    flex: 1,
  },
  settingValue: {
    color: colors.textMuted,
    marginLeft: 12,
    flexShrink: 1,
    textAlign: 'right',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  settingCard: {
    backgroundColor: '#F8FAFD',
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 8,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  navIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navIconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
  navLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  navLabelActive: {
    color: colors.primaryDark,
  },
});
