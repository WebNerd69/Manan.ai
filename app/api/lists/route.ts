import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { listsService } from "@/services/lists/lists.service";

const QuerySchema=z.object({conversationId:z.string().regex(/^[a-f\d]{24}$/iu).optional(),from:z.string().datetime().optional(),to:z.string().datetime().optional()}).strict();
export async function GET(request:Request){
  try{const userId=await requireUser(),params=new URL(request.url).searchParams,query=QuerySchema.parse({conversationId:params.get("conversationId")??undefined,from:params.get("from")??undefined,to:params.get("to")??undefined});return NextResponse.json({lists:await listsService.list(userId,{...(query.conversationId?{conversationId:query.conversationId}:{}),...(query.from?{from:new Date(query.from)}:{}),...(query.to?{to:new Date(query.to)}:{})})});}
  catch(error){return jsonError(error);}
}
