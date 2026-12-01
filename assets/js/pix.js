const encoder = new TextEncoder();

function tlv(tag, value) {
  const size = encoder.encode(value).length;
  if (size > 99) throw new Error("Campo Pix acima do limite permitido.");
  return tag + String(size).padStart(2, "0") + value;
}

function field(value, max) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/[^A-Z0-9 .,&'-]/g, "").trim().slice(0, max);
}

export function crc16(text) {
  let crc = 0xFFFF;
  for (const byte of encoder.encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function pixConfigured(pix) {
  if (typeof pix?.key !== "string" || typeof pix.merchantName !== "string" || typeof pix.merchantCity !== "string") return false;
  const key = pix.key.trim();
  const validKey = /^(?:\d{11}|\d{14}|\+[1-9]\d{8,14}|[^\x00-\x20@]+@[^\x00-\x20@]+\.[^\x00-\x20@]+|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(key);
  return validKey && /^[\x21-\x7E]+$/.test(key) && encoder.encode(key).length <= 77
    && Boolean(field(pix.merchantName, 25) && field(pix.merchantCity, 15));
}

export function generatePix(pix, amount, txid) {
  if (!pixConfigured(pix) || !Number.isSafeInteger(amount) || amount < 1 || amount > 9999999999 || !/^[A-Z0-9]{1,25}$/i.test(txid)) {
    throw new Error("Não foi possível gerar este Pix. Verifique os dados do recebedor.");
  }
  const value = Math.floor(amount / 100) + "." + String(amount % 100).padStart(2, "0");
  const payload = tlv("00", "01") + tlv("01", "11") + tlv("26", tlv("00", "br.gov.bcb.pix") + tlv("01", pix.key.trim()))
    + tlv("52", "0000") + tlv("53", "986") + tlv("54", value) + tlv("58", "BR")
    + tlv("59", field(pix.merchantName, 25)) + tlv("60", field(pix.merchantCity, 15))
    + tlv("62", tlv("05", txid)) + "6304";
  return payload + crc16(payload);
}
