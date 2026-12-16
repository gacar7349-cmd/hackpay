const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";

export const Random = {
  id(length = 10): string {
    let result = "";
    for (let index = 0; index < length; index += 1) {
      result += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return result;
  },
};
