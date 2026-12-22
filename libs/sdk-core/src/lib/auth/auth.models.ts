export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  id_token?: string;
}

export type NucliaDBRole = 'READER' | 'WRITER' | 'MANAGER';

export interface AuthInfo {
  auth: string;
  ip_info?: IPAddressInfo;
}

export interface IPAddressInfo {
  client?: string;
  available?: { [key: string]: string };
}

export type MagicActionType =
  | 'goaccount'
  | 'startonboarding'
  | 'join_regional_kb'
  | 'redict_to_kb'
  | 'account_ready_please_login';

export interface MagicAction {
  action: MagicActionType;
  token?: AuthTokens;
  account?: string;
  join_kb_token?: string;
  kb?: string;
  login_token?: AuthTokens;
  zone?: string;
  consent_url?: string;
  came_from?: string;
  needs_initial_setpassword?: boolean;
}
