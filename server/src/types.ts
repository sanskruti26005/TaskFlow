
export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Board {
  _id: string;
  name: string;
  description: string;
  owner: string | User;
  members: string[];
  inviteCode?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Column {
  _id: string;
  board: string;
  title: string;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Task {
  _id: string;
  board: string;
  column: string;
  title: string;
  description: string;
  labels: string[];
  order: number;
  createdBy: string;
  assignedTo?: string;
  dueDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: User;
}

export interface BoardResponse {
  success: boolean;
  count?: number;
  boards?: Board[];
  board?: Board;
}

export interface TaskResponse {
  success: boolean;
  tasks?: Task[];
  task?: Task;
}
