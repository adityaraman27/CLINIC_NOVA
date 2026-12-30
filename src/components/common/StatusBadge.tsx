import { PriorityLevel, QueueStatus } from '../../types';

export function StatusBadge({ status }: { status: QueueStatus }) {
  switch (status) {
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap">
          Completed
        </span>
      );
    case 'IN_CONSULTATION':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm whitespace-nowrap">
          In Consultation
        </span>
      );
    case 'CHECKED_IN':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm whitespace-nowrap">
          Checked In
        </span>
      );
    case 'WAITING':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap">
          Waiting
        </span>
      );
    case 'BOOKED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm whitespace-nowrap">
          Booked
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap">
          Cancelled
        </span>
      );
    case 'MISSED':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap">
          Missed
        </span>
      );
  }
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  if (priority === 'URGENT') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-sm whitespace-nowrap">
        Urgent
      </span>
    );
  }
  if (priority === 'SENIOR_CITIZEN') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap">
        Senior Citizen
      </span>
    );
  }
  return <span className="font-label text-label-sm text-light-on-surface-variant">Normal</span>;
}
