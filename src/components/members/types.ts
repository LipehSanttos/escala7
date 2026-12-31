export interface RoleItem {
  id: string;
  name: string;
  department_id: string;
}

export interface DepartmentItem {
  id: string;
  name: string;
  color: string;
  roles: RoleItem[];
}

export interface MemberGuardian {
  guardian_id: string;
  name: string;
  phone: string;
  relationship: string;
  is_primary: boolean;
}

export interface GuardianLinkInput {
  guardian_id: string;
  relationship: string;
  is_primary: boolean;
}

export interface MemberRecord {
  id: string;
  auth_user_id?: string | null;
  name: string;
  phone: string;
  email: string;
  is_active: boolean;
  system_role: "member" | "leader" | "admin";
  is_leader: boolean;
  is_child: boolean;
  parent_id?: string | null;
  parent_name?: string;
  parent_phone?: string;
  guardians: MemberGuardian[];
  children: { id: string; name: string }[];
  leader_status: "none" | "pending" | "approved";
  leader_nominated_by?: string;
  roles: {
    role_id: string;
    role_name: string;
    department_id?: string;
    department_name: string;
    department_color: string;
  }[];
  departments: {
    department_id: string;
    department_name: string;
    department_color?: string;
    is_department_leader: boolean;
  }[];
}

export interface MemberFormValues {
  name: string;
  phone: string;
  email: string;
  is_active: boolean;
  is_leader: boolean;
  is_child: boolean;
  guardians: GuardianLinkInput[];
  department_ids: string[];
  leader_department_ids: string[];
  role_ids: string[];
}

export function formatPhoneDisplay(phone?: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return phone || "";
}
