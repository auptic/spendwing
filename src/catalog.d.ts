declare module "*/spendwing-checkout/scripts/catalog.mjs" {
 export function catalog(refresh?:boolean):Promise<import("./offers").Feed & {currency:string}>;
}
