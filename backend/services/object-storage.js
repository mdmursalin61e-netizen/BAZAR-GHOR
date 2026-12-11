"use strict";
const crypto = require("node:crypto");
const { sanitizeStorageKey } = require("../security/validation");
const ALLOWED_CONTENT_TYPES = new Set(["image/jpeg","image/png","image/webp","image/gif","model/gltf-binary"]);
function getStorageConfig(env = process.env) {
  const endpoint=String(env.OBJECT_STORAGE_ENDPOINT||"").trim(), bucket=String(env.OBJECT_STORAGE_BUCKET||"").trim();
  const region=String(env.OBJECT_STORAGE_REGION||"auto").trim(), accessKeyId=String(env.OBJECT_STORAGE_ACCESS_KEY_ID||"").trim();
  const secretAccessKey=String(env.OBJECT_STORAGE_SECRET_ACCESS_KEY||"").trim();
  const publicBaseUrl=String(env.OBJECT_STORAGE_PUBLIC_BASE_URL||"").trim().replace(/\/+$/,"");
  return {endpoint,bucket,region,accessKeyId,secretAccessKey,publicBaseUrl,configured:Boolean(endpoint&&bucket&&region&&accessKeyId&&secretAccessKey&&publicBaseUrl)};
}
function isConfigured(env=process.env) { return getStorageConfig(env).configured; }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function hmac(key,value,encoding) { return crypto.createHmac("sha256",key).update(value).digest(encoding); }
function rfc3986(value) { return encodeURIComponent(value).replace(/[!'()*]/g,c=>"%" + c.charCodeAt(0).toString(16).toUpperCase()); }
function signingKey(secret,date,region) { const kDate=hmac("AWS4"+secret,date); const kRegion=hmac(kDate,region); const kService=hmac(kRegion,"s3"); return hmac(kService,"aws4_request"); }
function buildSignedRequest(options={}) {
  const config=options.config||getStorageConfig();
  if(!config.configured) throw new Error("Persistent object storage is not configured.");
  const method=options.method||"PUT", key=sanitizeStorageKey(options.key);
  const body=options.body===undefined?Buffer.alloc(0):Buffer.from(options.body);
  const contentType=String(options.contentType||"application/octet-stream").toLowerCase();
  if(body.length>25*1024*1024) throw new Error("Object exceeds the 25 MB upload limit.");
  if(method==="PUT"&&!ALLOWED_CONTENT_TYPES.has(contentType)) throw new Error("Unsupported object content type.");
  const endpoint=new URL(config.endpoint);
  const publicBase=new URL(config.publicBaseUrl);
  if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash) throw new Error("Object storage endpoint must not contain credentials or query parameters.");
  if(process.env.NODE_ENV==="production"&&(endpoint.protocol!=="https:"||publicBase.protocol!=="https:")) throw new Error("Object storage endpoint and public URL must use HTTPS in production.");
  const prefix=endpoint.pathname.replace(/^\/+|\/+$/g,"");
  const objectPath=[prefix,rfc3986(config.bucket)].concat(key.split("/").map(rfc3986)).filter(Boolean).join("/");
  const url=new URL(endpoint.origin+"/"+objectPath), payloadHash=sha256(body);
  const now=new Date(), amzDate=now.toISOString().replace(/[:-]|\.\d{3}/g,""), dateStamp=amzDate.slice(0,8);
  const canonicalHeaders="content-type:"+contentType+"\n"+"host:"+url.host+"\n"+"x-amz-content-sha256:"+payloadHash+"\n"+"x-amz-date:"+amzDate+"\n";
  const signedHeaders="content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest=[method,url.pathname,"",canonicalHeaders,signedHeaders,payloadHash].join("\n");
  const scope=dateStamp+"/"+config.region+"/s3/aws4_request";
  const stringToSign=["AWS4-HMAC-SHA256",amzDate,scope,sha256(canonicalRequest)].join("\n");
  const signature=hmac(signingKey(config.secretAccessKey,dateStamp,config.region),stringToSign,"hex");
  return {url,body,key,headers:{Authorization:"AWS4-HMAC-SHA256 Credential="+config.accessKeyId+"/"+scope+", SignedHeaders="+signedHeaders+", Signature="+signature,
    "Content-Type":contentType,"x-amz-content-sha256":payloadHash,"x-amz-date":amzDate},
    publicUrl:config.publicBaseUrl+"/"+key.split("/").map(rfc3986).join("/")};
}
async function putObject(options={}) {
  const signed=buildSignedRequest(options);
  const response=await fetch(signed.url,{method:"PUT",headers:signed.headers,body:signed.body,signal:AbortSignal.timeout(30000)});
  if(!response.ok) { const error=new Error("Object storage upload failed with HTTP "+response.status+"."); error.code="OBJECT_STORAGE_ERROR"; throw error; }
  return {key:signed.key,url:signed.publicUrl,provider:"s3-compatible",bytes:signed.body.length};
}
async function deleteObject(key) {
  const signed=buildSignedRequest({method:"DELETE",key,body:Buffer.alloc(0),contentType:"application/octet-stream"});
  const response=await fetch(signed.url,{method:"DELETE",headers:signed.headers,signal:AbortSignal.timeout(15000)});
  if(!response.ok&&response.status!==404) { const error=new Error("Object storage delete failed with HTTP "+response.status+"."); error.code="OBJECT_STORAGE_ERROR"; throw error; }
  return true;
}
module.exports={ALLOWED_CONTENT_TYPES,getStorageConfig,isConfigured,buildSignedRequest,putObject,deleteObject};
