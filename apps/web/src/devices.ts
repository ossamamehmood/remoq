import { service } from "./registry";
export type Device = {
  id: string;
  key: string;
  preview?:string;
  shape?:"Computer"|"Laptop"|"Mobile";
  alias?: string;
  name?: string;
  last?: number;
  role?: string;
  favorite?: boolean;
  blocked?: boolean;
};
const storage = "remoq.contacts.v2." + service;
export function contacts(): Device[] {
  const list = JSON.parse(localStorage.getItem(storage) || "[]");
  if (
    !Array.isArray(list) ||
    list.some((d) => !/^\d{9}$/.test(d.id) || typeof d.key !== "string")
  )
    throw Error("Invalid device history");
  return list.sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
}
export function save(list: Device[]) {
  localStorage.setItem(storage, JSON.stringify(list));
  window.dispatchEvent(new Event("remoq-devices"));
}
export function remember(
  id: string,
  key: string,
  blocked = false,
  role?: string,
  name?: string,
) {
  const list = contacts();
  if (list.some((d) => d.id === id && d.key !== key))
    throw Error("Device key changed");
  const known = list.find((d) => d.key === key);
  if (known?.blocked && !blocked) throw Error("Device blocked");
  save([
    {
      id,
      key,
      blocked,
      preview: blocked ? undefined : known?.preview,
      shape: blocked ? undefined : known?.shape,
      alias: known?.alias,
      name: blocked ? undefined : name?.replace(/[\p{Cc}\p{Cf}]/gu,"").trim().slice(0,32) || known?.name,
      last: blocked ? undefined : Date.now(),
      role,
      favorite: !blocked && known?.favorite,
    },
    ...list.filter((d) => d.key !== key),
  ]);
}
