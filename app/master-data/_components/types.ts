export type MasterRegistryKey =
  | 'function'
  | 'employee'
  | 'shift'
  | 'work-center';

export type Shift = {
  ShiftID: number;
  ShiftName: string | null;
};

export type WorkCenter = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

export type Employee = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
  Designation?: string | null;
  Department?: string | null;
};

export type PlantFunction = {
  FunctionID: number;
  FunctionName: string | null;
  AssignedCount?: number;
  UpdatedBy?: string | null;
  UpdatedAt?: string | null;
};

export type DarwinEmployeeLookup = {
  EmployeeID: string;
  EmployeeName: string | null;
  Designation: string | null;
  Department: string | null;
  Email: string | null;
  SamRoles: string[];
  SuggestedRole: string | null;
  AlreadyInMaster: boolean;
  ExistingRole: string | null;
};

export type MasterDataResponse = {
  success?: boolean;
  message?: string;
  shifts?: Shift[];
  workCenters?: WorkCenter[];
  employees?: Employee[];
  functions?: PlantFunction[];
  employee?: DarwinEmployeeLookup;
  toleranceKg?: number;
  toleranceUpdatedBy?: string | null;
  toleranceUpdatedAt?: string | null;
};

export type MasterMutationResponse = {
  success?: boolean;
  message?: string;
  toleranceKg?: number;
  toleranceUpdatedBy?: string | null;
  toleranceUpdatedAt?: string | null;
};

export type EditTarget =
  | {
      type: 'function';
      id: number;
      label: string;
      value: string;
      maxLength: number;
    }
  | {
      type: 'shift';
      id: number;
      label: string;
      value: string;
      maxLength: number;
    }
  | {
      type: 'work-center';
      id: number;
      label: string;
      value: string;
      maxLength: number;
    }
  | {
      type: 'employee';
      id: string;
      label: string;
      employeeName: string | null;
      value: string;
      maxLength: number;
    };

export type DeactivateTarget = {
  type: MasterRegistryKey;
  id: string | number;
  title: string;
  subtitle?: string;
  assignedCount?: number;
};
