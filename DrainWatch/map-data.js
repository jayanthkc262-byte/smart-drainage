'use strict'
// Teaching positions only. No surveyed assets or municipal network records.
// City design coordinates are thousandths of a degree east of 77.4 E and south of 13.15 N.
const citySites=[
 [191,113],[135,121],[241,172],[223,213],[182,221],[283,217],[242,241],[354,181],
 [195,49],[207,73],[225,104],[248,116],[240,191],[299,190],[315,177],
 [189,160],[207,165],[223,167],[199,183],[193,196],[168,208],[188,244],[212,234],
 [164,154],[155,140],[209,204],[255,226],[123,172],[109,189],[73,233]
]
// City-scale reference points for the other demonstration routes, in district menu order.
// The five relative offsets represent an invented training layout in each district.
const townCentres=[
 [12.972,77.595],[16.18,75.70],[15.14,76.92],[15.85,74.50],[13.25,77.71],[12.72,77.28],
 [17.91,77.52],[11.93,76.94],[13.43,77.73],[13.32,75.77],[14.23,76.40],[12.87,74.86],
 [14.46,75.92],[15.46,75.01],[15.43,75.63],[13.01,76.10],[14.80,75.40],[17.33,76.83],
 [12.42,75.74],[13.14,78.13],[15.35,76.15],[12.52,76.90],[12.31,76.65],[16.21,77.36],
 [13.93,75.57],[13.34,77.10],[13.34,74.75],[14.81,74.13],[15.27,76.39],[16.83,75.71],[16.77,77.14]
]
const townSites=[[108,99],[164,156],[219,127],[270,199],[323,222]]
function layoutPoint(n){return n.zoneIndex<6?citySites[n.index]:townSites[n.position]}
function mapPosition(n){
 const [x,y]=layoutPoint(n)
 if(n.zoneIndex<6)return [13.15-y/1000,77.4+x/1000]
 const [lat,lon]=townCentres[n.zoneIndex-5]
 return [lat-(y-160)*.00019,lon+(x-215)*.00019]
}
function mapWorld([lat,lon]){
 const rad=lat*Math.PI/180
 return [(180+lon)/360,(1-Math.asinh(Math.tan(rad))/Math.PI)/2]
}
function mapMatches(n,query){
 const clean=v=>v.toLowerCase().replace(/bangalore/g,'bengaluru').replace(/mysore/g,'mysuru').replace(/[^a-z0-9 ]/g,'').replace(/dn\s*0*(?=\d)/g,'dn')
 const terms=clean(query).trim().split(/\s+/)
 const name=clean([n.id,n.district,n.name,n.zone,n.asset.type].join(' '))
 return terms.every(word=>name.includes(word))
}
const mapLabels=[
 [194,39,'Yelahanka'],[224,65,'Jakkur'],[171,103,'Hebbal'],[241,94,'Nagavara'],[272,108,'Hennur'],
 [83,102,'Peenya'],[126,110,'Yeshwanthpur'],[145,133,'Malleshwaram',1],[109,146,'Rajajinagar'],
 [77,177,'Nagarbhavi'],[117,162,'Vijayanagar'],[65,224,'Kengeri'],[117,220,'Rajarajeshwari Nagar',1],
 [194,177,'Bengaluru',2],[191,151,'Vasanth Nagar',1],[236,155,'Ulsoor',1],[95,69,'Jalahalli'],
 [270,134,'Ramamurthy Nagar',1],[305,141,'KR Puram'],[357,169,'Whitefield'],[258,161,'Indiranagar'],
 [318,200,'Marathahalli'],[303,229,'Bellandur'],[285,246,'Sarjapur Road',1],[248,252,'HSR Layout'],
 [223,225,'Koramangala',1],[187,214,'Jayanagar'],[145,207,'Basavanagudi',1],[141,240,'Banashankari'],
 [183,255,'JP Nagar'],[215,244,'BTM Layout',1],[230,278,'Electronic City'],[338,107,'Hoskote Road',1],
 [242,188,'Domlur',1],[172,189,'Chickpet',1],[203,199,'Adugodi',1],[226,113,'Manyata Tech Park',1],
 [93,254,'Kengeri Satellite Town',1],[205,134,'RT Nagar',1],[290,177,'Doddanekundi',1],
 [170,77,'Vidyaranyapura',1],[283,56,'Bagalur',1],[54,131,'Nagasandra',1],[365,253,'Varthur',1]
]
