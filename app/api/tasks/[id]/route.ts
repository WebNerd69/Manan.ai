import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/services/http/response.service";
import { requireUser } from "@/setups/auth/clerk.setup";
import { tasksService } from "@/services/tasks/tasks.service";

const BodySchema=z.object({done:z.boolean(),version:z.number().int().nonnegative().optional()}).strict();
function parseVersion(request:Request){const value=request.headers.get("if-match");if(!value)return undefined;return z.coerce.number().int().nonnegative().parse(value.replace(/^W\//u,"").replace(/^"|"$/gu,""));}

export async function PATCH(request:Request,context:{params:Promise<{id:string}>}){
  try{
    const userId=await requireUser(),{id}=await context.params,body=BodySchema.parse(await request.json());
    const headerVersion=parseVersion(request);
    const result=await tasksService.setDone(userId,id,body.done,body.version??headerVersion);
    return NextResponse.json(result,{headers:{ETag:`"${result.task.version}"`}});
  }catch(error){return jsonError(error);}
}
