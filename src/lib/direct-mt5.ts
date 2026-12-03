import { apiRequest } from "@/lib/mopsentry-api";

export type DirectAccount = {
  id: string;
  broker_server: string;
  account_login: string;
  account_name: string | null;
  broker_name: string | null;
  account_currency: string | null;
  connection_status: string;
  access_mode: string;
  last_sync_at: string | null;
  created_at: string;
};

export function pendingDirectAccount(userId: string, server: string, login: string) {
  const brokerServer = server.trim();
  const accountLogin = login.trim();
  if (!brokerServer || /[\r\n\u0000]/.test(brokerServer)) throw new Error("Enter your broker's MT5 server name.");
  if (!/^\d+$/.test(accountLogin)) throw new Error("Enter an account login containing numbers only.");
  if (!userId) throw new Error("Please sign in again.");
  return { user_id:userId, platform:"MT5", broker_server:brokerServer, account_login:accountLogin, access_mode:"investor", connection_status:"pending" };
}

export function directAccountStatus(account: Pick<DirectAccount,"connection_status"|"last_sync_at">, now=Date.now()) {
  const syncedAt=account.last_sync_at?Date.parse(account.last_sync_at):NaN;
  const hasSync=Number.isFinite(syncedAt)&&syncedAt<=now;
  if(account.connection_status==="connected"&&hasSync)return {confirmed:true,label:"Connected · last reported by bridge"};
  if(account.connection_status==="connected")return {confirmed:false,label:"Awaiting bridge confirmation"};
  if(!hasSync||account.connection_status==="pending")return {confirmed:false,label:"Bridge setup required"};
  return {confirmed:false,label:"Not connected · last reported by bridge"};
}

export class DirectAccountSignInRequired extends Error {
  constructor(){super("Please sign in again.");}
}

export function directAccountsApi() {
  async function owner() {
    try {
      const result=await apiRequest<{user:{id:string}}>("/api/auth/me");
      if(!result.user?.id)throw new DirectAccountSignInRequired();
      return result.user.id;
    } catch { throw new DirectAccountSignInRequired(); }
  }
  return {
    async list():Promise<DirectAccount[]> {
      await owner();
      const result=await apiRequest<{accounts:DirectAccount[]}>("/api/direct-accounts");
      return result.accounts??[];
    },
    async create(server:string,login:string):Promise<void> {
      const payload=pendingDirectAccount(await owner(),server,login);
      await apiRequest("/api/direct-accounts",{method:"POST",body:JSON.stringify(payload)});
    },
    async remove(id:string):Promise<void> {
      await owner();
      await apiRequest("/api/direct-accounts",{method:"DELETE",body:JSON.stringify({id})});
    },
  };
}
