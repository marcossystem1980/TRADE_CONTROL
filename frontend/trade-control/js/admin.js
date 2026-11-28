const ACCESS = {
 financeiro:{userId:null,email:'',active:false,fullName:'',loaded:false},
 diretoria:{userId:null,email:'',active:false,fullName:'',loaded:false}
};
let ACCESS_LOAD_ERROR = '';
let ACCESS_LOADING = true;
const PROFILE_PHOTO_BUCKET = 'trade-perfis';
const MAX_PROFILE_PHOTO_SIZE = 5 * 1024 * 1024;

async function invokeAdminAccess(body) {
 const db = window.tradeSupabase;
 if (!db) throw new Error('A conexão com o Supabase não está disponível.');
 const { data, error } = await db.functions.invoke('trade-admin-access', { body });
 if (error) {
  let message = error.message || 'Falha ao acessar o serviço de gerenciamento de usuários.';
  try { const payload = await error.context?.json?.(); message = payload?.error || payload?.message || message; } catch (_) {}
  throw new Error(message);
 }
 if (data?.error) throw new Error(data.error);
 return data;
}
const tabSt = {todas:null,aguardando:['aguardando'],confirmadas:['confirmado'],nao_localizados:['nao_recebido']};
A.closeTop = () => {
 const modals = document.querySelectorAll('.md');
 modals[modals.length - 1]?.remove();
};
A.currentNegRows = [];
A.detailsFromList = index => {
 const row = A.currentNegRows[index];
 if (row?.id && typeof A.details === 'function') A.details(row.id);
};
A.historyDetails = index => {
 const row = LOG[index];
 if (!row) return;
 App.modal(
  App.lionTitle('Detalhes do histórico','Registro de auditoria e rastreabilidade.'),
  `<div class="detail-hero"><span class="detail-eyebrow">REGISTRO DE AUDITORIA</span><h2>${esc(row.t)}</h2><span>${esc(row.w)}</span></div><div class="detail-grid"><div><small>Responsável</small><b>${esc(row.u)}</b></div><div><small>Data e horário</small><b>${esc(row.w)}</b></div><div class="wide"><small>Descrição completa</small><b>${esc(row.t)}</b></div></div><div class="note">Este registro é somente leitura para preservar a integridade do histórico.</div>`
 );
};
const integrationPending = () => toast('O módulo ainda está carregando os dados do Supabase.');
// Fallbacks temporários para impedir gravações locais enquanto os módulos reais são carregados.
A.nova = integrationPending;
A.new = integrationPending;
A.cadRows = () => '<div class="emp">Carregando cadastros do Supabase…</div>';

A.renderSettings = () => {
 const p = PERFIS.admin;
 const accessCard = (key, title, subtitle) => {
  const state = ACCESS[key];
  const stateLabel = ACCESS_LOADING ? 'Carregando' : (ACCESS_LOAD_ERROR ? 'Indisponível' : (!state.userId ? 'Não cadastrado' : (state.active ? 'Ativo' : 'Bloqueado')));
  const stateClass = !ACCESS_LOADING && state.userId && state.active ? 'active' : '';
  return `<form class="access-card" onsubmit="event.preventDefault();A.saveAccess('${key}',this)">
   <div class="access-head"><div><b>${title}</b><small>${subtitle}</small></div><span class="access-state ${stateClass}">${stateLabel}</span></div>
   <label>E-mail de acesso<input type="email" name="email" value="${esc(state.email)}" placeholder="informar e-mail" required autocomplete="off"></label>
   <label>Situação do acesso<select name="active"><option value="true" ${state.active?'selected':''}>Ativo</option><option value="false" ${!state.active?'selected':''}>Bloqueado</option></select></label>
   <label>Nova senha<input type="password" name="password" placeholder="Definir ou redefinir senha" autocomplete="new-password" minlength="8"></label>
   <label>Confirmar senha<input type="password" name="confirmPassword" placeholder="Repita a nova senha" autocomplete="new-password"></label>
   <button class="btn gh" type="submit" ${ACCESS_LOADING?'disabled':''}>Salvar acesso</button>
  </form>`;
 };
 return `<div class="settings-layout">
  <section class="c settings-card"><div class="section-head"><div><h3>Meu perfil</h3><p>Dados de identificação do administrador</p></div></div>
   <form id="profileForm" onsubmit="event.preventDefault();App.saveProfile(this)">
    <div class="profile-editor"><div class="avatar avatar-large" id="profilePreview">${p.photo?`<img src="${p.photo}" alt="Foto do perfil">`:esc((p.name||'A').slice(0,1).toUpperCase())}</div><label class="upload-control">Adicionar / trocar foto<input type="file" name="profilePhoto" accept="image/jpeg,image/png,image/webp" onchange="A.previewPhoto(this)"></label></div>
    <p class="form-hint">O nome e a foto são salvos no seu perfil. Ao alterar o e-mail, o Supabase solicitará confirmação; por padrão, o link é enviado ao endereço atual e ao novo endereço.</p>
    <div class="settings-fields"><label>Nome de exibição<input name="displayName" value="${esc(p.name)}" required maxlength="120" autocomplete="name"></label><label>E-mail do administrador<input name="profileEmail" type="email" value="${esc(p.email)}" required autocomplete="email"></label></div>
    <button class="btn gold" type="submit">Salvar perfil</button>
   </form>
  </section>
  <section class="c settings-card"><div class="section-head"><div><h3>Controle de acessos</h3><p>Gerencie o acesso às áreas Financeiro e Diretoria</p></div></div>
   ${ACCESS_LOAD_ERROR?`<div class="integration-notice"><strong>Não foi possível carregar os acessos.</strong> ${esc(ACCESS_LOAD_ERROR)}. Confira se a função segura trade-admin-access foi publicada no Supabase.</div>`:''}
   <div class="access-grid">${accessCard('financeiro','Financeiro','Conferência de recebimentos')}${accessCard('diretoria','Diretoria','Visualização gerencial')}</div>
   <p class="form-hint">Em contas existentes, deixe a senha em branco para mantê-la. Para criar um novo acesso, informe uma senha com pelo menos 8 caracteres. A alteração de e-mail e senha de outra pessoa é executada por serviço seguro, nunca pela chave pública do navegador.</p>
  </section>
  <section class="c settings-card"><div class="section-head"><div><h3>Segurança do administrador</h3><p>Área reservada para atualização da própria senha</p></div></div>
   <form class="settings-fields" onsubmit="event.preventDefault();A.saveOwnPassword(this)">
    <label>Senha atual<input type="password" name="current" required autocomplete="current-password"></label>
    <div class="r2"><label>Nova senha<input type="password" name="next" required minlength="8" autocomplete="new-password"></label><label>Confirmar nova senha<input type="password" name="confirm" required minlength="8" autocomplete="new-password"></label></div>
    <button class="btn gh" type="submit">Atualizar minha senha</button>
   </form>
  </section>
 </div>`;
};

A.previewPhoto = input => {
 const file = input.files?.[0];
 if (!file) return;
 if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { toast('Use uma imagem JPG, PNG ou WebP.'); input.value=''; return; }
 if (file.size > MAX_PROFILE_PHOTO_SIZE) { toast('A foto deve ter no máximo 5 MB.'); input.value=''; return; }
 const reader = new FileReader();
 reader.onload = () => { const preview=$('#profilePreview'); if(preview) preview.innerHTML=`<img src="${reader.result}" alt="Prévia da foto">`; };
 reader.onerror = () => toast('Não foi possível ler a imagem selecionada.');
 reader.readAsDataURL(file);
};

A.loadSettingsData = async () => {
 const db = window.tradeSupabase;
 const user = window.tradeCurrentUser;
 const profile = window.tradeCurrentProfile;
 if (!db || !user || !profile) return;
 PERFIS.admin.name = profile.full_name || user.email || 'Administrador Trade';
 PERFIS.admin.email = user.email || '';
 if (profile.avatar_path) {
  const { data, error } = await db.storage.from(PROFILE_PHOTO_BUCKET).createSignedUrl(profile.avatar_path, 3600);
  if (!error && data?.signedUrl) PERFIS.admin.photo = data.signedUrl;
 }
 try {
  const result = await invokeAdminAccess({ action:'list' });
  for (const [key, role] of [['financeiro','finance'],['diretoria','director']]) {
   const item = result?.accesses?.[role] || null;
   ACCESS[key] = item ? { userId:item.userId, email:item.email || '', active:item.active === true, fullName:item.fullName || '', loaded:true } : { userId:null, email:'', active:false, fullName:'', loaded:true };
  }
  ACCESS_LOAD_ERROR = '';
 } catch (error) {
  console.error('Falha ao carregar os acessos administrativos:', error);
  ACCESS_LOAD_ERROR = error.message || 'Serviço de gerenciamento indisponível';
 } finally {
  ACCESS_LOADING = false;
  App.refreshHeader();
  if (location.hash.slice(1).split('/')[0] === 'settings') App.go();
 }
};

App.saveProfile = async form => {
 const db = window.tradeSupabase;
 const user = window.tradeCurrentUser;
 const profile = window.tradeCurrentProfile;
 if (!db || !user || !profile) { toast('Não foi possível identificar a sessão do administrador.'); return; }
 const button = form.querySelector('button[type="submit"]');
 const originalText = button?.textContent || 'Salvar perfil';
 const displayName = form.querySelector('[name="displayName"]')?.value.trim();
 const newEmail = form.querySelector('[name="profileEmail"]')?.value.trim().toLowerCase();
 const file = form.querySelector('[name="profilePhoto"]')?.files?.[0] || null;
 if (!displayName) { toast('Informe o nome de exibição.'); return; }
 if (!newEmail) { toast('Informe o e-mail do administrador.'); return; }
 if (file && (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > MAX_PROFILE_PHOTO_SIZE)) { toast('Selecione uma imagem JPG, PNG ou WebP de até 5 MB.'); return; }
 if (button) { button.disabled=true; button.textContent='Salvando…'; }
 let uploadedPath = null;
 try {
  const changes = { full_name:displayName };
  if (file) {
   const ext = file.type === 'image/png' ? 'png' : (file.type === 'image/webp' ? 'webp' : 'jpg');
   uploadedPath = `${user.id}/perfil-${Date.now()}.${ext}`;
   const { error: uploadError } = await db.storage.from(PROFILE_PHOTO_BUCKET).upload(uploadedPath, file, { cacheControl:'3600', upsert:false, contentType:file.type });
   if (uploadError) throw uploadError;
   changes.avatar_path = uploadedPath;
  }
  const { data, error } = await db.from('profiles').update(changes).eq('id',user.id).select('id,full_name,username,role,is_active,avatar_path').single();
  if (error) throw error;
  window.tradeCurrentProfile = data;
  PERFIS.admin.name = data.full_name || displayName;
  if (uploadedPath) {
   const { data:signed, error:signedError } = await db.storage.from(PROFILE_PHOTO_BUCKET).createSignedUrl(uploadedPath,3600);
   if (signedError) console.warn('Foto salva, mas não foi possível gerar a prévia assinada:',signedError);
   PERFIS.admin.photo = signed?.signedUrl || '';
   const oldPath = profile.avatar_path;
   if (oldPath && oldPath !== uploadedPath) {
    const { error:removeError } = await db.storage.from(PROFILE_PHOTO_BUCKET).remove([oldPath]);
    if (removeError) console.warn('Não foi possível remover a foto anterior:',removeError);
   }
  }
  App.refreshHeader();
  let message = 'Perfil atualizado com sucesso.';
  if (newEmail !== String(user.email || '').toLowerCase()) {
   const { error:emailError } = await db.auth.updateUser({ email:newEmail });
   if (emailError) message += ` Porém, o e-mail não foi alterado: ${emailError.message}`;
   else message += ' Enviamos uma confirmação para o novo e-mail. A alteração será concluída após a confirmação.';
  }
  toast(message);
  App.go();
 } catch (error) {
  if (uploadedPath) await db.storage.from(PROFILE_PHOTO_BUCKET).remove([uploadedPath]).catch(()=>{});
  console.error('Erro ao salvar perfil do administrador:',error);
  toast(error.message || 'Não foi possível salvar o perfil.');
 } finally {
  if (button) { button.disabled=false; button.textContent=originalText; }
 }
};

A.saveAccess = async (role,form) => {
 const key = role === 'financeiro' ? 'financeiro' : (role === 'diretoria' ? 'diretoria' : null);
 if (!key) return;
 const email = form.querySelector('[name="email"]')?.value.trim().toLowerCase();
 const active = form.querySelector('[name="active"]')?.value === 'true';
 const password = form.querySelector('[name="password"]')?.value || '';
 const confirmPassword = form.querySelector('[name="confirmPassword"]')?.value || '';
 if (!email) { toast('Informe o e-mail de acesso.'); return; }
 if (password && password.length < 8) { toast('A nova senha deve ter pelo menos 8 caracteres.'); return; }
 if (password !== confirmPassword) { toast('As senhas informadas não coincidem.'); return; }
 const button = form.querySelector('button[type="submit"]');
 const originalText = button?.textContent || 'Salvar acesso';
 if (button) { button.disabled=true; button.textContent='Salvando…'; }
 try {
  const result = await invokeAdminAccess({ action:'save', role:key==='financeiro'?'finance':'director', userId:ACCESS[key].userId, email, active, password:password || undefined });
  ACCESS[key] = { userId:result.userId, email:result.email || email, active:result.active === true, fullName:result.fullName || '', loaded:true };
  ACCESS_LOAD_ERROR = '';
  form.querySelector('[name="password"]').value='';
  form.querySelector('[name="confirmPassword"]').value='';
  toast(result.created ? 'Conta criada e acesso configurado.' : 'Acesso atualizado com sucesso.');
  App.go();
 } catch (error) {
  console.error('Erro ao salvar acesso:',error);
  toast(error.message || 'Não foi possível atualizar o acesso.');
 } finally {
  if (button) { button.disabled=false; button.textContent=originalText; }
 }
};

A.saveOwnPassword = async form => {
 const db = window.tradeSupabase;
 const user = window.tradeCurrentUser;
 const current = form.querySelector('[name="current"]')?.value || '';
 const next = form.querySelector('[name="next"]')?.value || '';
 const confirm = form.querySelector('[name="confirm"]')?.value || '';
 if (!user?.email) { toast('Não foi possível identificar o e-mail da sessão.'); return; }
 if (!current || !next || !confirm) { toast('Preencha os três campos de senha.'); return; }
 if (next.length < 8) { toast('A nova senha deve ter pelo menos 8 caracteres.'); return; }
 if (next !== confirm) { toast('A confirmação da nova senha não confere.'); return; }
 const button = form.querySelector('button[type="submit"]');
 const originalText = button?.textContent || 'Atualizar minha senha';
 if (button) { button.disabled=true; button.textContent='Validando…'; }
 try {
  const { error:verifyError } = await db.auth.signInWithPassword({ email:user.email, password:current });
  if (verifyError) throw new Error('A senha atual está incorreta.');
  const { error:updateError } = await db.auth.updateUser({ password:next });
  if (updateError) throw updateError;
  form.reset();
  toast('Senha do administrador atualizada com sucesso.');
 } catch (error) {
  console.error('Erro ao atualizar senha do administrador:',error);
  toast(error.message || 'Não foi possível atualizar a senha.');
 } finally {
  if (button) { button.disabled=false; button.textContent=originalText; }
 }
};

App.init({title:'Trade Control · Trade',role:'Trade · Administrador',roleKey:'admin',user:'Admin Trade',
 nav:[{id:'dash',label:'Dashboard',icon:'dash'},{id:'neg',label:'Negociações',icon:'neg'},{id:'conf',label:'Conferência',icon:'conf'},{id:'cad',label:'Cadastros',icon:'cad'},{id:'rel',label:'Relatórios',icon:'rel'},{id:'fech',label:'Fechamentos',icon:'fech'}],
 pages:{
  dash:{title:'Dashboard',sub:'Visão geral da operação de trade',tabs:[['geral','Visão geral'],['grupos','Grupos e classificações'],['fab','Fabricantes'],['evolucao','Evolução'],['pend','Pendências']],render:t=>P.dash(t)},
  neg:{title:'Negociações',sub:'Cadastre e acompanhe os acordos comerciais',acts:()=>window.tradeNegotiationsStatus==='initialized'?'<button class="btn gold" onclick="A.nova()">+ Nova negociação</button>':'',tabs:[['todas','Todas'],['aguardando','Aguardando'],['confirmadas','Confirmadas'],['nao_localizados','Não localizados']],
   render:()=>card('Carregando negociações','Consultando os registros e vínculos no Supabase.','<div class="emp">Aguarde a conclusão da conexão…</div>')},
  conf:{title:'Conferência financeira',sub:'Acompanhe o que o Financeiro já validou',tabs:[['fila','Resultados'],['hist','Histórico de alterações']],render:t=>{if(t==='hist')return card('Histórico de alterações','A integração do histórico geral de auditoria do Trade será concluída em uma etapa própria.',tbl([['Data',r=>r.w],['Responsável',r=>`<b>${esc(r.u)}</b>`],['Alteração',r=>esc(r.t)]],LOG,'O histórico geral do Trade ainda não está conectado ao Supabase.','A.historyDetails'));A.currentNegRows=filterRows(NEG).filter(r=>r.status!=='historico');const footer=`<tr class="table-total-row"><td><b>Total exibido · ${A.currentNegRows.length} negociações</b></td><td class="n"><b>${BRL(sum(A.currentNegRows,r=>r.valor))}</b></td><td class="n"><b>${BRL(sum(A.currentNegRows,r=>r.rec||0))}</b></td><td colspan="2"></td></tr>`;return filterBar(true)+card('Recebimentos conferidos','Selecione uma linha para consultar os detalhes',tbl([['Negociação',r=>`<b>${esc(r.fab)}</b><small>${esc(r.marca)}</small>`],['Negociado',r=>BRL(r.valor),'n'],['Recebido',r=>r.rec?BRL(r.rec):'—','n'],['Conferido em',r=>DT(r.data)],['Situação',r=>badge(r.status)]],A.currentNegRows,'Nenhum recebimento no período.','A.detailsFromList',footer));}},
  cad:{title:'Cadastros',sub:'Parceiros, identificações PIX, lojas e classificações',acts:()=>window.tradeCatalogStatus==='initialized' && !['grupos','classes'].includes(location.hash.split('/')[1]||'fab')?'<button class="btn gold" onclick="A.new()">+ Novo cadastro</button>':'',tabs:[['fab','Fabricantes'],['pix','Identificações PIX'],['marcas','Marcas'],['grupos','Grupos'],['lojas','Lojas'],['classes','Classificações'],['acoes','Tipos de ações']],render:t=>card(({fab:'Fabricantes e fornecedores',pix:'Identificações financeiras',marcas:'Marcas e linhas',grupos:'Grupos',lojas:'Lojas por grupo comercial',classes:'Classificações',acoes:'Tipos de ações'})[t], 'Clique em um cadastro para consultar, editar ou excluir',A.cadRows(t))},
  rel:{title:'Relatórios',sub:'Análises comerciais e financeiras',tabs:RELTABS,render:t=>P.rel({fab:'fab',grupo:'grupo',classe:'classe',acao:'acao'}[t])},
  fech:{title:'Fechamentos e exportações',sub:'Excel mensal, backup completo e histórico',tabs:[['mensal','Exportação mensal'],['backup','Backup completo'],['hist','Histórico']],render:t=>t==='backup'?card('Backup completo','Todos os dados históricos, de todos os anos, com origem e histórico de alterações','<button class="btn" onclick="toast(\'Exportação real será conectada na etapa de integração.\')">Exportar backup em Excel</button>'):t==='hist'?card('Histórico demonstrativo de fechamentos','Os registros abaixo são ilustrativos e ainda não representam dados consultados no Supabase.',tbl([['Competência',r=>`<b>${r[0]}</b>`],['Arquivo',r=>r[1]],['Gerado em',r=>r[2]],['Por',r=>r[3]]],[['10/2026','fechamento-2026-10.xlsx','03/11/2026','Admin Trade'],['09/2026','fechamento-2026-09.xlsx','02/10/2026','Admin Trade'],['08/2026','fechamento-2026-08.xlsx','01/09/2026','Admin Trade']])):card('Exportação mensal','Escolha a competência e gere o Excel',`<div class="fl"><select>${opts(['Outubro/2026','Setembro/2026','Agosto/2026'])}</select><button class="btn gold" onclick="toast('Exportação real será conectada na etapa de integração.')">Gerar Excel</button></div><p class="form-hint">Abas previstas: Resumo gerencial · Negociações · Recebimentos · Fabricantes · Identificações financeiras · Histórico de conferências</p>`)},
  settings:{title:'Configurações',sub:'Perfil do administrador e controle de acessos',render:()=>A.renderSettings()}
 }
});

// Carrega dados reais do perfil e das contas Financeiro/Diretoria.
A.loadSettingsData();
