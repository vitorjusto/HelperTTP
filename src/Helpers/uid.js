
let seq = 1
export const uid = () => `${Date.now().toString(36)}${seq++}`