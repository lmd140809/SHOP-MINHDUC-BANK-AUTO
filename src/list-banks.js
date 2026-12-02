import "dotenv/config";
import { apiPayRequest } from "./apipay.js";
try {
  const result = await apiPayRequest("/v1/client/banks", { method: "GET" });
  const banks = result?.data?.message;
  if (!Array.isArray(banks)) throw new Error("Unexpected ApiPay banks response: " + JSON.stringify(result));
  console.log("Connected ApiPay bank accounts:");
  for (const bank of banks) {
    console.log(JSON.stringify({
      publicId: bank.publicId,
      bankCode: bank.bankCode,
      bankName: bank.bankName,
      accountName: bank.accountName,
      accountNumber: bank.accountNumber,
      status: bank.status
    }, null, 2));
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
