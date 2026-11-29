import { sendTestEmail } from '../src/email.ts';

const recipient = process.argv[2];
if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
  console.error('Usage: npm run email:test -- recipient@example.com');
  process.exitCode = 1;
} else {
  try {
    const messageId = await sendTestEmail(recipient);
    console.log(`SMTP accepted test message for ${recipient}. Message ID: ${messageId}`);
  } catch (error) {
    console.error('SMTP test failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
