import {defineConfig} from 'drizzle-kit';
export default defineConfig({schema:'./db/work-schema.ts',out:'./local-workflow-migrations',dialect:'sqlite'});
