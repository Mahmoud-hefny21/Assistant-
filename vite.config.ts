import {readFile,writeFile} from 'node:fs/promises'
import {brotliCompressSync,gzipSync,constants} from 'node:zlib'
import { defineConfig } from "vitest/config";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
	plugins: [tailwind(),{name:'compress-assets',apply:'build',async writeBundle(_,bundle){
for(const file of Object.keys(bundle)){
if(!/\.(js|css)$/.test(file))continue
const path='dist/'+file
const b=await readFile(path)
if(b.length>1024)await Promise.all([writeFile(path+'.br',brotliCompressSync(b,{params:{[constants.BROTLI_PARAM_QUALITY]:6}})),writeFile(path+'.gz',gzipSync(b))])
}
}}],
	build: { outDir: "dist" },
	test: {
		fileParallelism: false,
		setupFiles: ["tests/isolation.ts"],
		include: ["tests/**/*.test.ts"],
	},
});
