import {normalise} from '../domain.mjs';

// Authored examples only. Never update this vocabulary from a live request.
const training = {
  search: [
    'find a flat in Cardiff','houses to rent','look for a home','find a room','search for tenants',
    'rent a cottage','search wanted adverts','browse homes','show me properties','budget under £700',
    'show flats in London','shared house in Leeds','rooms with bills included','rent a house in Bristol','properties to let',
    'find a tenant','change the rent limit','up to £900 pcm','room in a flatshare','budget from £600',
    'wanted ads in Wales','adjust my budget','filter the search','show a studio','I want a room',
    'I need a property','show houses in England','rent under £500','flats to rent','search by area and budget'
  ],
  compare: [
    'compare my choices','which is cheaper','compare two houses','compare three flats','selected offers',
    'contrast these results','which one is cheapest','compare bills','price difference','which rent is lower',
    'costs less','difference in rent','compare the listings','both of these','compare the selected homes',
    'which costs more','cheaper overall','which one is less expensive','compare rent and bills','contrast my shortlist',
    'side by side','compare rooms','which has bills included','compare all three','what are the differences',
    'compare adverts','compare the properties together','which includes bills','both rents','compare first and second'
  ],
  draft: [
    'draft my listing','write an advert','suggest a description','prepare a wanted advert','draft a title',
    'suggest wording','create a listing','write a description','compose a title','make an ad',
    'advertise a property','post an advert','suggest an advert title','write a listing','draft this notice',
    'create an ad','improve my description','generate a title','help writing my ad','draft a post',
    'compose an advert','wording for a listing','write this up','suggest a headline for my listing','advertise my home',
    'turn this into an ad','suggest a draft','my property details','prepare listing text','post a room'
  ],
  help: [
    'help me sign in','how do I send an enquiry','how can I contact a landlord','message an advertiser','my advert is missing',
    'why is my advert pending','what happens after submission','speak to a human','human help','need support',
    'how do I report','how can I delete my account','my listing expired','report an advert','my account details',
    'get in touch','can I enquire','what about privacy','explain how this works','how do I save a search',
    'can you help','why is my ad hidden','how to remove a saved search','talk to someone','signing in',
    'is my data private','help in Welsh please','how does it work','how do I submit','account support'
  ],
  area: [
    'average rent in Cardiff','local prices','rental statistics','tell me about this area','area information',
    'typical monthly rent','ONS rent data','average cost of renting','rental market','what does it cost here',
    'neighbourhood facts','how expensive is Cardiff','local rents','rent trends','rent around here',
    'typical cost locally','average private rent','area figures','local housing statistics','is Bristol expensive',
    'how much is the rent here','what do renters pay','council average','what is the average rent','ONS figures for Wales',
    'how much does it cost','typical rent for this neighbourhood','local information','is Cardiff cheaper than London','district statistics'
  ]
};

function features(text) {
  const words=normalise(text).split(' ').filter(Boolean);
  return words.concat(words.slice(1).map((word,i)=>words[i]+' '+word));
}
const vocabulary=new Set();
const classes=Object.entries(training).map(([intent,examples])=>{
  const counts=new Map();
  const tokens=examples.flatMap(features);
  for(const token of tokens) {
    vocabulary.add(token);
    counts.set(token,(counts.get(token)??0)+1);
  }
  return {intent,counts,total:tokens.length};
});

export function predict(text,threshold=0) {
  const words=features(text).filter(w=>vocabulary.has(w));
  if(new Set(words).size<2) return {intent:null,margin:0};
  const ranked=classes.map(({intent,counts,total})=>({
    intent,score:words.reduce((s,w)=>s+Math.log((1+(counts.get(w)??0))/(total+vocabulary.size)),-Math.log(classes.length))
  })).sort((a,b)=>b.score-a.score);
  const margin=ranked[0].score-ranked[1].score;
  return {intent:margin>threshold?ranked[0].intent:null,margin};
}
