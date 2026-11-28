App.init({title:'Trade Control · Diretoria',role:'Diretoria · Visualização',roleKey:'diretoria',user:'Diretoria',
 nav:[{id:'dash',label:'Dashboard',icon:'dash'},{id:'rel',label:'Relatórios',icon:'rel'}],
 pages:{
  dash:{title:'Visão da diretoria',sub:'Quanto negociamos, quanto recebemos e quanto falta receber',tabs:[['geral','Visão geral'],['grupos','Grupos e classificações'],['fab','Fabricantes'],['evolucao','Evolução']],render:t=>P.dash(t)},
  rel:{title:'Relatórios gerenciais',sub:'Consulta executiva em modo somente leitura',tabs:RELTABS,render:t=>P.rel({fab:'fab',grupo:'grupo',classe:'classe',acao:'acao'}[t])}
 }
});
