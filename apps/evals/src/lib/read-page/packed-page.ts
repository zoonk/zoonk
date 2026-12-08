import { html, raw } from "./html";
import { PAGE_STYLE } from "./page-style";
import { bytesToPng, payloadHash } from "./png-carrier";

/** A page as T3 Code shows it (a small shell naming its PNG) and as one portable file. */
export type PackedPage = { png: Buffer; portable: string; shell: (pngPath: string) => string };

/**
 * Decodes the picture's pixels back into the page, checks it arrived whole, then runs it. Only a
 * page that ran gets its `zoonk-build` stamp, so `pnpm pr:capture` never certifies a failed load.
 */
function loader({ build, hash, length }: { build: string; hash: number; length: number }): string {
  return `(function(){var img=document.getElementById("zr-data"),status=document.getElementById("zr-status");function fail(){status.textContent="This page didn't load. Ask for a new one."}function go(){try{var c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;var x=c.getContext("2d",{willReadFrequently:true});x.drawImage(img,0,0);var p=x.getImageData(0,0,c.width,c.height).data,b=new Uint8Array(c.width*c.height*3),j=0;for(var k=0;k<p.length;k+=4){b[j++]=p[k];b[j++]=p[k+1];b[j++]=p[k+2]}var n=((b[0]<<24)|(b[1]<<16)|(b[2]<<8)|b[3])>>>0,body=b.subarray(4,4+n),h=0;for(var q=0;q<body.length;q++){h=(Math.imul(h,31)+body[q])>>>0}if(n!==${length}||h!==${hash}){fail();return}var page=JSON.parse(new TextDecoder().decode(body)),s=document.createElement("style");s.textContent=page.css;document.head.appendChild(s);document.body.innerHTML=page.body;new Function(page.script)();var m=document.createElement("meta");m.name="zoonk-build";m.content=${JSON.stringify(build)};document.head.appendChild(m)}catch(e){fail()}}if(img.complete&&img.naturalWidth){go()}else{img.onload=go;img.onerror=fail}})();`;
}

function shellHtml({ script, src, title }: { script: string; src: string; title: string }): string {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
      </head>
      <body>
        <p id="zr-status">Loading…</p>
        <img id="zr-data" alt="" hidden src="${src}" />
        <script>
          ${raw(script)};
        </script>
      </body>
    </html>`.markup;
}

/**
 * Packs a page's markup, the shared style and its script into a PNG, and writes the loader that
 * unpacks it. tsx names functions with `__name`, which the shipped script defines for itself.
 * `build` is the code that wrote it (`sourcesStamp`), so `pnpm pr:capture` can certify a picture of it.
 */
export function packPage({
  body,
  build,
  script,
  title,
}: {
  body: string;
  build: string;
  script: string;
  title: string;
}): PackedPage {
  const payload = Buffer.from(
    JSON.stringify({ body, css: PAGE_STYLE, script: `var __name=function(f){return f};${script}` }),
    "utf8",
  );

  const png = bytesToPng(payload);
  const unpack = loader({ build, hash: payloadHash(payload), length: payload.length });

  return {
    png,
    portable: shellHtml({
      script: unpack,
      src: `data:image/png;base64,${png.toString("base64")}`,
      title,
    }),
    shell: (pngPath) => shellHtml({ script: unpack, src: pngPath, title }),
  };
}
