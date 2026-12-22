export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

// O acesso ao localStorage fica adiado: assim o erro dele cai no `try` de quem chama.
export const browserStorage: KeyValueStorage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
