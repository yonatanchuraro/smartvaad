export type Role = 'admin' | 'tenant' | 'maintenance';

export interface User {
  id: string;
  name: string;
  role: Role;
  unitId?: string;
  title?: string;
}

export interface Account extends User {
  email: string;
  active: boolean;
}

export interface Unit {
  id: string;
  number: number;
  floor: number;
  tenantName: string;
  phone: string;
  monthlyFee: number;
}

export type IssueCategory = 'elevator' | 'plumbing' | 'electric' | 'cleaning' | 'gardening';
export type Urgency = 'low' | 'medium' | 'high';
export type IssueStatus = 'open' | 'assigned' | 'in_progress' | 'done';

export interface IssueEvent {
  at: string;
  text: string;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  location: string;
  /** Set by the building manager only; undefined = not yet prioritized. */
  urgency?: Urgency;
  status: IssueStatus;
  image?: string;
  reportedBy: string;
  unitId?: string;
  assignedTo?: string;
  assignedName?: string;
  createdAt: string;
  updatedAt: string;
  techNotes: string;
  cost?: number;
  history: IssueEvent[];
}

export type PaymentStatus = 'paid' | 'late' | 'pending';

export interface Payment {
  id: string;
  unitId: string;
  month: string; // YYYY-MM
  amount: number;
  status: PaymentStatus;
  paidAt?: string;
  remindedAt?: string;
}

export type ExpenseCategory = 'electricity' | 'cleaning' | 'elevator' | 'repairs' | 'gardening' | 'insurance';

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  description: string;
  issueId?: string;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface Poll {
  id: string;
  title: string;
  description: string;
  options: PollOption[];
  /** Votes per option (aggregate – ballots are secret). */
  results: Record<string, number>;
  /** Options chosen by the caller's own apartment(s): unitId -> optionId */
  myVotes: Record<string, string>;
  createdAt: string;
  endsAt: string;
  closed: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  urgent: boolean;
  author: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: 'new_issue';
  issueId: string;
  text: string;
  createdAt: string;
  read: boolean;
}

export interface CollectionStats {
  units: number; total: number; paid: number; paidUnits: number; lateUnits: number; pendingUnits: number;
}

export interface DB {
  units: Unit[];
  accounts: Account[];
  notifications: Notification[];
  issues: Issue[];
  payments: Payment[];
  transactions: Transaction[];
  polls: Poll[];
  announcements: Announcement[];
  collection: CollectionStats;
}
