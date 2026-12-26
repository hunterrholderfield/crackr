// The front page. It has one job: get the player to press "Begin Cracking...", which opens the menu (menu.js).
const landingCard=()=>inviteCard()+'<h2>Seven locks. Name what nobody else would.</h2><button class="go" id="b-begin">Begin Cracking...</button>';
function wireLanding(){$('b-begin').onclick=openMenu}
