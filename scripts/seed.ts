import { demo } from '../src/db.ts';
import { seedDemo } from '../src/seed.ts';

if (!demo) throw new Error('Set DEMO_MODE=true to install fictional demo data.');
console.log(seedDemo() ? 'Demo records installed. See DEMO_ACCESS.md.' : 'Demo records already exist.');
