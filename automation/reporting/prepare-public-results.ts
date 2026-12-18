import { preparePublicResults } from './PublicAllureReport.js';

const count = await preparePublicResults();
console.log(`Prepared ${count} public Allure results.`);
