import { apiRequest } from "./mopsentry-api";
export type ActivityStatus="saved"|"queued"|"acknowledged"|"failed"|"info";
export async function recordActivity(eventType:string,status:ActivityStatus,message:string,details:Record<string,unknown>={}){
  try{await apiRequest("/api/activity",{method:"POST",body:JSON.stringify({event_type:eventType,status,message,details})});}
  catch(error){console.warn("MOPSENTRY activity log write failed:",error instanceof Error?error.message:error);}
}
