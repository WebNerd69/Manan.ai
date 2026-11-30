import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { listsService } from "@/services/lists/lists.service";

const BodySchema=z.object({checked:z.boolean(),version:z.number().int().nonnegative().optional()}).strict();
function parseVersion(request:Request){const raw=request.headers.get("if-match");if(!raw)return undefined;return z.coerce.number().int().nonnegative().parse(raw.replace(/^W\//u,"").replace(/^"|"$/gu,""));}
export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
  try{const userId=await requireUser(),{id}=await context.params,body=BodySchema.parse(await request.json()),result=await listsService.setChecked(userId,id,body.checked,body.version??parseVersion(request));return NextResponse.json(result,{headers:{ETag:`"${result.item.version}"`}});}
  catch(error){return jsonError(error);}
}
