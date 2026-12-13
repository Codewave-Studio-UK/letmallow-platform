export const plans={renter:{name:'Renter Plus',amount:600},landlord:{name:'Landlord Plus',amount:1200},extra:{name:'Extra advert',amount:300}};
export const limits=(role,plus)=>role==='landlord'?{ads:plus?5:1,analytics:plus}:{responses:plus?30:3,wanted:plus?3:1,early:plus};
