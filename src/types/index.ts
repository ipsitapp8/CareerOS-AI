export type PipelineStage = 'wishlist' | 'applied' | 'interviewing' | 'offer' | 'rejected';

export interface ApplicationCompany {
  id: string;
  name: string;
}

export interface Application {
  id: string;
  jobTitle: string;
  jobUrl: string | null;
  salaryRange: string | null;
  stage: PipelineStage;
  position: number;
  referralInfo: string | null;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
  company: ApplicationCompany;
}

export const PIPELINE_STAGES: { key: PipelineStage; label: string; color: string }[] = [
  { key: 'wishlist', label: 'Wishlist', color: 'var(--text-muted)' },
  { key: 'applied', label: 'Applied', color: 'var(--status-info)' },
  { key: 'interviewing', label: 'Interviewing', color: 'var(--status-warning)' },
  { key: 'offer', label: 'Offer', color: 'var(--status-success)' },
  { key: 'rejected', label: 'Rejected', color: 'var(--status-error)' },
];
