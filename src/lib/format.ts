import type { PriorityLevel, ReportListItem, ReportStatus } from '../types';

export function formatDisplayDateTime(value: string) {
  const date = new Date(value);

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateLabel(value: string) {
  const date = new Date(value);

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeLabel(value: string) {
  const date = new Date(value);

  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStatusMeta(status: ReportStatus) {
  if (status === 'resolved') {
    return {
      label: 'Resolved',
      backgroundColor: '#DCFCE7',
      textColor: '#059669',
    };
  }

  if (status === 'under_investigation') {
    return {
      label: 'Under Review',
      backgroundColor: '#DBEAFE',
      textColor: '#1D4ED8',
    };
  }

  if (status === 'forwarded') {
    return {
      label: 'Forwarded',
      backgroundColor: '#DBEAFE',
      textColor: '#1D4ED8',
    };
  }

  if (status === 'verified') {
    return {
      label: 'Verified',
      backgroundColor: '#FEF3C7',
      textColor: '#B45309',
    };
  }

  return {
    label: 'Pending',
    backgroundColor: '#F3F4F6',
    textColor: '#6B7280',
  };
}

export function getPriorityAccent(priority: PriorityLevel) {
  if (priority === 'high') {
    return '#F59E0B';
  }

  if (priority === 'medium') {
    return '#2F62E8';
  }

  return '#10B981';
}

export function getTimelineSteps(report: ReportListItem) {
  return [
    {
      title: 'Report Submitted',
      detail: formatDisplayDateTime(report.createdAt),
      done: true,
    },
    {
      title: 'Verified by Barangay',
      detail: report.verifiedAt
        ? `${report.assignedStaffName ?? 'Barangay Staff'} - ${formatDisplayDateTime(report.verifiedAt)}`
        : 'Pending verification by barangay staff',
      done:
        report.status === 'verified' ||
        report.status === 'forwarded' ||
        report.status === 'under_investigation' ||
        report.status === 'resolved',
    },
    {
      title: 'Forwarded to ACG',
      detail: report.forwardedAt
        ? formatDisplayDateTime(report.forwardedAt)
        : 'Pending endorsement to the Anti-Cybercrime Group',
      done:
        report.status === 'forwarded' ||
        report.status === 'under_investigation' ||
        report.status === 'resolved',
    },
    {
      title: 'Case Resolution',
      detail: report.resolvedAt
        ? formatDisplayDateTime(report.resolvedAt)
        : 'Pending review by the Anti-Cybercrime Group',
      done: report.status === 'resolved',
    },
  ];
}

export function getNextStepCopy(report: ReportListItem) {
  if (report.status === 'submitted') {
    return 'Your report is waiting for initial verification. Upload clear screenshots early so barangay staff can review it faster.';
  }

  if (report.status === 'verified') {
    return 'Your report has been verified by barangay staff and is waiting for forwarding to the Anti-Cybercrime Group.';
  }

  if (report.status === 'forwarded') {
    return 'The case has been forwarded to ACG. Watch the Messages tab for any request for more details or supporting evidence.';
  }

  if (report.status === 'under_investigation') {
    return 'An investigator is now reviewing the case. Keep your receipts, screenshots, and contact details available if follow-up is needed.';
  }

  return 'This report is marked resolved. Keep your tracking code and uploaded evidence in case a future follow-up is needed.';
}
