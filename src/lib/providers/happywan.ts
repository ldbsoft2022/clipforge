import { BaseProvider, ProviderError } from "./base";
import type { MediaType, Model, ProviderConfig, TaskStatus, TaskStatusEnum, VideoOptions, VideoResult } from "./types";
interface Envelope<T>{output?:T;code?:string;message?:string}
interface RemoteTask{task_id?:string;task_status?:string;video_url?:string;cover_image_url?:string;submit_time?:string;end_time?:string;code?:string;message?:string}
function endpoint(v:string):string{const raw=(v||"").trim().replace(/\/+$/,"");if(!raw)throw new ProviderError("HappyWan 必须配置业务空间专属 Endpoint","MISSING_ENDPOINT","happywan");let u:URL;try{u=new URL(raw)}catch{throw new ProviderError("HappyWan Endpoint 格式无效","INVALID_ENDPOINT","happywan")}if(u.protocol!=="https:"||!u.hostname.endsWith(".maas.aliyuncs.com"))throw new ProviderError("HappyWan 仅支持 HTTPS 业务空间专属域名，不能使用 dashscope.aliyuncs.com","INVALID_ENDPOINT","happywan");return raw.toLowerCase().endsWith("/api/v1")?raw:raw+"/api/v1"}
function statusOf(v?:string):TaskStatusEnum{switch((v||"").toUpperCase()){case"PENDING":return"pending";case"RUNNING":return"processing";case"SUCCEEDED":return"completed";case"FAILED":case"UNKNOWN":return"failed";case"CANCELED":case"CANCELLED":return"cancelled";default:return"pending"}}
function ratio(o:VideoOptions):string{const r=(o.width||720)/(o.height||1280);if(Math.abs(r-16/9)<.06)return"16:9";if(Math.abs(r-1)<.06)return"1:1";if(Math.abs(r-3/4)<.06)return"3:4";if(Math.abs(r-4/3)<.06)return"4:3";return"9:16"}
function resolution(o:VideoOptions):string{const edge=Math.max(o.width||0,o.height||0);return edge>=1800?"1080P":edge>0&&edge<=900?"480P":"720P"}
export class HappyWanProvider extends BaseProvider{
 readonly name="happywan";readonly displayName="HappyWan";
 constructor(c:ProviderConfig){super({...c,baseUrl:endpoint(c.baseUrl)})}
 async generateImage():Promise<never>{throw new ProviderError("HappyWan 仅支持视频生成","UNSUPPORTED_MODE",this.name)}
 async submitVideoTask(o:VideoOptions):Promise<{taskId:string;modelId:string}>{
  if(!o.prompt?.trim())throw new ProviderError("视频提示词不能为空","EMPTY_PROMPT",this.name);
  const frames=!!(o.firstFrameUrl||o.lastFrameUrl),refs=!!(o.referenceImageUrls?.length||o.referenceVideoUrls?.length||o.referenceAudioUrls?.length);
  if(frames&&refs)throw new ProviderError("HappyWan 首尾帧不能与参考图片、视频或音频混用","INCOMPATIBLE_MEDIA",this.name);
  const media:Array<{type:string;url:string}>=[];
  if(o.firstFrameUrl)media.push({type:"first_frame",url:o.firstFrameUrl});
  if(o.lastFrameUrl)media.push({type:"last_frame",url:o.lastFrameUrl});
  for(const u of o.referenceImageUrls||[])media.push({type:"reference_image",url:u});
  for(const u of o.referenceVideoUrls||[])media.push({type:"reference_video",url:u});
  for(const u of o.referenceAudioUrls||[])media.push({type:"reference_audio",url:u});
  const x=o.extra||{};
  const referenceType=typeof x.reference_task_type==="string"?x.reference_task_type:(refs?"reference":"auto");
  if(!["auto","reference","edit","extend"].includes(referenceType))throw new ProviderError("HappyWan reference_task_type 参数无效","INVALID_TASK_TYPE",this.name);
  if(referenceType==="edit"&&!o.referenceVideoUrls?.length)throw new ProviderError("HappyWan 视频编辑任务必须提供 reference_video 素材","EDIT_REQUIRES_VIDEO",this.name);
  const isEditOrExtend=referenceType==="edit"||referenceType==="extend";
  const duration=isEditOrExtend?-1:(Number.isInteger(o.duration)&&(o.duration as number)>=2&&(o.duration as number)<=45?o.duration:-1);
  const outputRatio=isEditOrExtend?"adaptive":(typeof x.ratio==="string"?x.ratio:ratio(o));
  if(referenceType==="extend"&&(o.referenceImageUrls?.length||o.referenceAudioUrls?.length||!o.referenceVideoUrls?.length))throw new ProviderError("HappyWan extend 仅支持 reference_video 素材","INVALID_EXTEND_MEDIA",this.name);
  const parameters:Record<string,unknown>={reference_task_type:referenceType,resolution:typeof x.resolution==="string"?x.resolution:resolution(o),ratio:outputRatio,duration,audio:o.audioEnabled!==false};
  if(typeof x.output_format==="string")parameters.output_format=x.output_format;
  const modelId=o.modelId||"happywan";
  const res=await this.request<Envelope<{task_id?:string}>>("/services/aigc/video-generation/video-synthesis",{method:"POST",body:{model:modelId,input:{prompt:o.prompt,...(media.length?{media}:{})},parameters},headers:{"X-DashScope-Async":"enable"},idempotent:false});
  if(!res.output?.task_id)throw new ProviderError(res.message||"HappyWan 未返回 task_id，请检查地域、Endpoint 和 API Key",res.code||"NO_TASK_ID",this.name);
  return{taskId:res.output.task_id,modelId}
 }
 async generateVideo(o:VideoOptions):Promise<VideoResult>{const t=await this.submitVideoTask(o);const s=await this.waitForTask(t.taskId,{interval:15000,maxAttempts:180});if(!s.result||!("videoUrls"in s.result)||!s.result.videoUrls.length)throw new ProviderError("HappyWan 任务完成但没有视频地址","NO_VIDEO_URL",this.name);return s.result as VideoResult}
 async getTaskStatus(id:string):Promise<TaskStatus>{const res=await this.request<Envelope<RemoteTask>>("/tasks/"+encodeURIComponent(id));const d=res.output||{},status=statusOf(d.task_status),r:TaskStatus={taskId:d.task_id||id,status,createdAt:d.submit_time,updatedAt:d.end_time};if(status==="completed"&&d.video_url){r.progress=100;r.result={taskId:d.task_id||id,videoUrls:[d.video_url],coverImageUrl:d.cover_image_url,modelId:"",hasAudio:true}}else if(status==="failed"){r.error=d.message||res.message||"HappyWan 任务失败或已过期";r.errorCode=d.code||res.code||"TASK_FAILED"}else if(status==="processing")r.progress=50;else if(status==="pending")r.progress=0;return r}
 async listModels(type?:MediaType):Promise<Model[]>{if(type==="image")return[];return[{id:"happywan",name:"HappyWan",description:"文生视频、首尾帧、参考素材和视频编辑",modes:["text-to-video","image-to-video","video-to-video"],mediaType:"video",provider:this.name,supportsAudio:true},{id:"happywan-prime",name:"HappyWan Prime",description:"HappyWan Prime（需在对应地域开通）",modes:["text-to-video","image-to-video","video-to-video"],mediaType:"video",provider:this.name,supportsAudio:true},
      {id:"happywan-prime-us",name:"HappyWan Prime US",description:"HappyWan Prime 美国地域版本（需在对应地域开通）",modes:["text-to-video","image-to-video","video-to-video"],mediaType:"video",provider:this.name,supportsAudio:true}]}
}
