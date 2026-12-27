import {randomUUID} from "node:crypto";
import products from "./products.json" with {type:"json"};
const sku=process.argv[2];
if(!Object.hasOwn(products,sku)){
 console.error("Choose compute, search or inference.");process.exit(1);
}
const request=randomUUID();
console.log(JSON.stringify({mode:"simulation",sku,...products[sku],currency:"USD",status:"pending review",url:"http://127.0.0.1:5173/#checkout/"+sku+"/"+request},null,2));
