import type { GuidanceItem, SafetyTip, ScamType } from './types';

export const reportTypeOptions: ScamType[] = [
  'Phishing',
  'Investment',
  'Fake Seller',
  'Identity Theft',
  'Other',
];

export const safetyTips: SafetyTip[] = [
  {
    id: 'tip-1',
    title: 'Pause before you pay',
    body: 'Scammers try to create urgency. Take a screenshot, verify the sender, and ask a trusted barangay staff member if unsure.',
  },
  {
    id: 'tip-2',
    title: 'Protect personal codes',
    body: 'Never share OTPs, passwords, or account recovery codes through chat, calls, or links sent by unknown contacts.',
  },
  {
    id: 'tip-3',
    title: 'Double-check sellers',
    body: 'Look for recent reviews, verified business pages, and payment methods that protect buyers before ordering online.',
  },
  {
    id: 'tip-4',
    title: 'Report early',
    body: 'Fast reporting helps barangay staff preserve evidence and forward credible cases to investigators sooner.',
  },
];

export const faqItems: GuidanceItem[] = [
  {
    id: 'faq-1',
    question: 'How do I file a report?',
    answer:
      'Open the Reports tab, choose the scam type, write what happened, and attach screenshots or photos before submitting.',
  },
  {
    id: 'faq-2',
    question: 'What happens after reporting?',
    answer:
      'Barangay staff review the case first. Verified cases can then be forwarded to the Anti-Cybercrime Group for further action.',
  },
  {
    id: 'faq-3',
    question: 'Can I track my report?',
    answer:
      'Yes. Every report receives a tracking ID and a progress timeline so you can monitor verification, forwarding, and resolution.',
  },
  {
    id: 'faq-4',
    question: 'Is my information private?',
    answer:
      'Yes. ClickSmart is designed to share reports only with authorized barangay personnel and designated anti-cybercrime contacts.',
  },
];
