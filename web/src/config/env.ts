// Único lugar do front que lê import.meta.env (gate G5). O `npm run up` define VITE_API_URL
// com o endereço da API da cópia; o padrão só vale para quem roda `npm run dev` na mão.
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:4000'
