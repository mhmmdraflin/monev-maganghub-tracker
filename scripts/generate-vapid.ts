import webPush from "web-push";

const keys = webPush.generateVAPIDKeys();
console.log("Salin pasangan kunci ini ke file .env Anda:\n");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY="${keys.publicKey}"`);
console.log(`VAPID_PRIVATE_KEY="${keys.privateKey}"`);
console.log(`VAPID_SUBJECT="mailto:admin@example.com"`);
