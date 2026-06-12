let produtosGlobais = [];
let carrinho = JSON.parse(localStorage.getItem('carrinho')) || [];

function atualizarBadge() {
    const badge = document.getElementById('badge-carrinho');
    const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
    if(totalItens > 0) {
        badge.style.display = 'block';
        badge.innerText = totalItens;
    } else {
        badge.style.display = 'none';
    }
}

function salvarCarrinho() {
    localStorage.setItem('carrinho', JSON.stringify(carrinho));
    atualizarBadge(); // Corrigido erro de digitação que quebrava o script
}

function mudarTela(idTela) {
    document.querySelectorAll('.tab-content').forEach(tela => tela.style.display = 'none');
    document.getElementById(idTela).style.display = 'block';
    
    // Tratamento de abas corrigido
    if(idTela === 'tela-vitrine' || idTela === 'tela-painel') carregarProdutos();
    else if(idTela === 'tela-editar') carregarProdutosEdicao();
    else if(idTela === 'tela-metricas') carregarMetricas();
    else if(idTela === 'tela-carrinho') renderizarCarrinho();
    else if(idTela === 'tela-encomendas') carregarEncomendas();
    else if(idTela === 'tela-cadastro') { /* apenas exibe o form HTML */ } 
}

function gerarEstrelas(nota) {
    let html = '';
    const cheias = Math.floor(nota);
    for(let i = 0; i < cheias; i++) html += '★';
    if(nota % 1 !== 0) html += '★';
    for(let i = html.length; i < 5; i++) html += '☆';
    return html + ` <span style="color:#666; font-size:12px;">(${nota})</span>`;
}

async function carregarProdutos() {
    try {
        const response = await fetch('/api/produtos');
        produtosGlobais = await response.json();
        
        const listaVitrine = document.getElementById('lista-vitrine');
        const listaPainel = document.getElementById('lista-painel');
        listaVitrine.innerHTML = ''; listaPainel.innerHTML = '';

        produtosGlobais.forEach(p => {
            let htmlPreco = '';
            if (p.valor_original && p.valor_original > p.valor_venda) {
                htmlPreco = `
                    <p class="preco" style="font-size: 14px; color: #999; font-weight: normal; margin: 0; text-decoration: line-through;">R$ ${p.valor_original.toFixed(2)}</p>
                    <p class="preco" style="margin: 0 0 4px 0;">R$ ${p.valor_venda.toFixed(2)}</p>
                `;
            } else {
                htmlPreco = `<p class="preco" style="margin: 0 0 4px 0;">R$ ${p.valor_venda.toFixed(2)}</p>`;
            }

            listaVitrine.innerHTML += `
                <div class="card-produto-ml vitrine-click" onclick="abrirDetalhesProduto(${p.id})">
                    <img src="${p.imagem}" onerror="this.src='https://via.placeholder.com/200'">
                    <div class="info">
                        <h3>${p.nome}</h3>
                        <div class="estrelas-vitrine">${gerarEstrelas(p.estrelas || 5)}</div>
                        ${htmlPreco}
                        <span style="color:#00a650; font-size:12px; font-weight:bold;">Chegará grátis</span>
                    </div>
                </div>
            `;

            listaPainel.innerHTML += `
                <div class="card-produto-ml">
                    <img src="${p.imagem}" onerror="this.src='https://via.placeholder.com/200'">
                    <div class="info">
                        <h3><strong>${p.nome}</strong></h3>
                        ${htmlPreco}
                        <div class="detalhes-dono">
                            <div>Estoque: <strong>${p.quantidade_estoque} un.</strong></div>
                            <div>Custo: R$ ${p.valor_compra.toFixed(2)}</div>
                            <div style="color: #d9534f; margin-top: 4px;">Desc. Máx Permitido: <strong>${p.desconto_maximo}%</strong></div>
                        </div>
                        <input type="number" id="qtd-${p.id}" min="1" value="1" style="width:100%; margin-top:5px;">
                        <input type="number" id="desc-${p.id}" min="0" max="${p.desconto_maximo}" value="0" placeholder="Desconto %" style="width:100%; margin-top:5px;">
                        <button class="btn-vender" onclick="registrarVendaPainel(${p.id})">Vender (Admin)</button>
                        <button class="btn-excluir" onclick="excluirProduto(${p.id})">Excluir</button>
                    </div>
                </div>
            `;
        });
    } catch (error) { console.error(error); }
}

function abrirDetalhesProduto(id) {
    const p = produtosGlobais.find(item => item.id === id);
    if (!p) return;

    let imagensGaleria = [p.imagem];
    if (p.imagens_extras) {
        const extras = p.imagens_extras.split('|').filter(url => url.trim() !== '');
        imagensGaleria = imagensGaleria.concat(extras);
    }

    let miniaturasHtml = imagensGaleria.map((img, index) => 
        `<img src="${img}" class="miniatura ${index===0?'ativa':''}" onclick="mudarImagemPrincipal(this, '${img}')" onerror="this.style.display='none'">`
    ).join('');

    let htmlPrecoDetalhes = '';
    if (p.valor_original && p.valor_original > p.valor_venda) {
        htmlPrecoDetalhes = `
            <p style="text-decoration: line-through; color: #999; font-size: 18px; margin: 0;">R$ ${p.valor_original.toFixed(2)}</p>
            <p class="preco-grande" style="margin-top: 0; margin-bottom: 16px;">R$ ${p.valor_venda.toFixed(2)}</p>
        `;
    } else {
        htmlPrecoDetalhes = `<p class="preco-grande" style="margin-bottom: 16px;">R$ ${p.valor_venda.toFixed(2)}</p>`;
    }

    document.getElementById('detalhes-conteudo').innerHTML = `
        <div class="produto-detalhe-container">
            <div class="galeria-imagens">
                <img src="${p.imagem}" id="imagem-destaque" class="imagem-principal">
                <div class="miniaturas">${miniaturasHtml}</div>
            </div>
            <div class="info-detalhe">
                <p style="color:#999; font-size:12px; margin:0 0 8px 0;">Novo</p>
                <h1>${p.nome}</h1>
                <div class="avaliacao">${gerarEstrelas(p.estrelas || 5)}</div>
                ${htmlPrecoDetalhes}
                <div class="estoque-info">
                    <p style="margin: 0; font-weight:bold; color: ${p.quantidade_estoque > 0 ? '#333' : '#ff4d4d'};">
                        ${p.quantidade_estoque > 0 ? 'Estoque disponível' : 'Sem estoque'}
                    </p>
                    <p style="font-size:14px; color:#666;">Quantidade disponíveis: ${p.quantidade_estoque}</p>
                </div>
                ${p.quantidade_estoque > 0 ? 
                    `<button onclick="addAoCarrinhoEDirecionar(${p.id})" style="background: #3483fa; color: white; padding: 16px; border: none; border-radius: 6px; width: 100%; cursor: pointer; font-size: 16px; font-weight: bold; margin-bottom: 10px;">Comprar agora</button>
                     <button onclick="adicionarAoCarrinho(${p.id})" style="background: rgba(65,137,230,.15); color: #3483fa; padding: 16px; border: none; border-radius: 6px; width: 100%; cursor: pointer; font-size: 16px; font-weight: bold;">Adicionar ao carrinho</button>` 
                    : '<button disabled style="background:#ccc; padding: 16px; border:none; width:100%; border-radius:6px;">Esgotado</button>'}
                <button class="btn-encomendar-detalhe" onclick="criarEncomendaDireta(${p.id})">📋 Encomendar Produto</button>
            </div>
        </div>
    `;
    mudarTela('tela-detalhes');
}

function mudarImagemPrincipal(elemento, url) {
    document.getElementById('imagem-destaque').src = url;
    document.querySelectorAll('.miniatura').forEach(el => el.classList.remove('ativa'));
    elemento.classList.add('ativa');
}

function adicionarAoCarrinho(id) {
    const produto = produtosGlobais.find(p => p.id === id);
    if (!produto) return;
    
    const itemExistente = carrinho.find(i => i.id === id);
    if (itemExistente) {
        if (itemExistente.quantidade < produto.quantidade_estoque) {
            itemExistente.quantidade += 1;
            alert("Quantidade atualizada no carrinho!");
        } else {
            alert("Estoque máximo atingido para este item.");
        }
    } else {
        carrinho.push({ id: produto.id, nome: produto.nome, preco: produto.valor_venda, imagem: produto.imagem, quantidade: 1, estoqueMax: produto.quantidade_estoque });
        alert("Adicionado ao carrinho!");
    }
    salvarCarrinho();
}

function addAoCarrinhoEDirecionar(id) {
    adicionarAoCarrinho(id);
    mudarTela('tela-carrinho');
}

function alterarQtdCarrinho(index, delta) {
    const item = carrinho[index];
    const novaQtd = item.quantidade + delta;
    if (novaQtd > 0 && novaQtd <= item.estoqueMax) {
        item.quantidade = novaQtd;
    } else if (novaQtd === 0) {
        carrinho.splice(index, 1);
    } else {
        alert("Limite de estoque atingido.");
    }
    salvarCarrinho();
    renderizarCarrinho();
}

function removerDoCarrinho(index) {
    carrinho.splice(index, 1);
    salvarCarrinho();
    renderizarCarrinho();
}

function renderizarCarrinho() {
    const divLista = document.getElementById('lista-carrinho');
    const divResumo = document.getElementById('carrinho-resumo');
    divLista.innerHTML = '';
    
    if (carrinho.length === 0) {
        divLista.innerHTML = '<p style="text-align:center; color:#666; padding:40px 0;">Seu carrinho está vazio.</p>';
        divResumo.style.display = 'none';
        return;
    }

    let total = 0;
    carrinho.forEach((item, index) => {
        total += item.preco * item.quantidade;
        divLista.innerHTML += `
            <div class="item-carrinho">
                <img src="${item.imagem}">
                <div class="carrinho-info">
                    <h4 style="margin:0 0 5px 0; font-size:14px;">${item.nome}</h4>
                    <span style="font-weight:bold;">R$ ${item.preco.toFixed(2)}</span>
                </div>
                <div class="carrinho-acoes">
                    <button onclick="alterarQtdCarrinho(${index}, -1)" style="padding:5px 10px; border:1px solid #ccc; background:#f9f9f9;">-</button>
                    <span>${item.quantidade}</span>
                    <button onclick="alterarQtdCarrinho(${index}, 1)" style="padding:5px 10px; border:1px solid #ccc; background:#f9f9f9;">+</button>
                    <button onclick="removerDoCarrinho(${index})" style="padding:5px; border:none; background:transparent; color:#ff4d4d; margin-left:10px;">🗑️</button>
                </div>
            </div>
        `;
    });
    
    document.getElementById('total-carrinho-valor').innerText = `R$ ${total.toFixed(2)}`;
    divResumo.style.display = 'block';
}

async function finalizarCompraCarrinho() {
    if(carrinho.length === 0) return;
    
    try {
        const response = await fetch('/api/carrinho/comprar', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(carrinho)
        });
        const res = await response.json();
        if(response.ok) {
            alert('Compra finalizada com sucesso! Obrigado.');
            carrinho = [];
            salvarCarrinho();
            mudarTela('tela-vitrine');
        } else {
            alert('Erro: ' + res.mensagem);
        }
    } catch (error) { console.error(error); alert("Falha na conexão."); }
}

async function criarEncomendaDireta(id) {
    const nomeCliente = prompt("Por favor, digite o seu nome completo para registrar a encomenda:");
    if (!nomeCliente || nomeCliente.trim() === "") {
        alert("O nome é obrigatório para registrar a encomenda!");
        return;
    }

    const dados = {
        produto_id: id,
        quantidade: 1,
        nome_cliente: nomeCliente.trim()
    };

    try {
        const res = await fetch('/api/encomendas', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(dados)
        });
        if (res.ok) {
            alert("Encomenda registrada com sucesso!");
            mudarTela('tela-encomendas');
        } else {
            alert("Erro ao registrar encomenda.");
        }
    } catch (error) { console.error(error); }
}

async function carregarEncomendas() {
    try {
        const res = await fetch('/api/encomendas');
        const encomendas = await res.json();
        const tbody = document.getElementById('corpo-tabela-encomendas');
        tbody.innerHTML = '';

        if (encomendas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#666;">Nenhuma encomenda pendente.</td></tr>`;
            return;
        }

        encomendas.forEach(e => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${e.nome_cliente}</strong></td>
                    <td>${e.nome_produto}</td>
                    <td>${e.quantidade} un.</td>
                    <td><strong>R$ ${e.valor_total.toFixed(2)}</strong></td>
                    <td>
                        <button class="btn-efetivar-enc" onclick="efetivarEncomenda(${e.id})">Comprar (Vender)</button>
                        <button class="btn-cancelar-enc" onclick="cancelarEncomenda(${e.id})">Remover</button>
                    </td>
                </tr>
            `;
        });
    } catch (error) { console.error(error); }
}

async function efetivarEncomenda(id) {
    if (confirm("Deseja confirmar a venda desta encomenda? O estoque será baixado e o faturamento computado.")) {
        try {
            const res = await fetch(`/api/encomendas/${id}/efetivar`, { method: 'POST' });
            const data = await res.json();
            if (res.ok) {
                alert("Encomenda convertida em venda com sucesso!");
                carregarEncomendas();
            } else {
                alert(data.mensagem);
            }
        } catch (error) { console.error(error); }
    }
}

async function cancelarEncomenda(id) {
    if (confirm("Remover esta encomenda do sistema?")) {
        await fetch(`/api/encomendas/${id}`, { method: 'DELETE' });
        carregarEncomendas();
    }
}

document.getElementById('form-add-perfume').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const imgsExtras = [
        document.getElementById('img_extra_1').value,
        document.getElementById('img_extra_2').value,
        document.getElementById('img_extra_3').value,
        document.getElementById('img_extra_4').value,
        document.getElementById('img_extra_5').value
    ].filter(v => v.trim() !== '').join('|');

    const precoNormal = parseFloat(document.getElementById('venda').value);
    const precoPromoInput = document.getElementById('promocional').value;

    let vendaFinal = precoNormal;
    let originalFinal = precoNormal;

    if (precoPromoInput && precoPromoInput.trim() !== "") {
        vendaFinal = parseFloat(precoPromoInput);
        originalFinal = precoNormal;
    }

    const dados = {
        nome: document.getElementById('nome').value, 
        custo: document.getElementById('custo').value,
        venda: vendaFinal, 
        original: originalFinal,
        estoque: document.getElementById('estoque').value,
        desconto: document.getElementById('desconto').value, 
        estrelas: document.getElementById('estrelas').value,
        imagem: document.getElementById('imagem_url').value,
        imagens_extras: imgsExtras
    };
    try {
        const response = await fetch('/api/produtos', {
            method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(dados)
        });
        if (response.ok) {
            alert('Salvo com sucesso!');
            document.getElementById('form-add-perfume').reset();
            mudarTela('tela-painel');
        }
    } catch (error) { console.error(error); }
});

async function registrarVendaPainel(id) {
    const inputDesc = document.getElementById(`desc-${id}`);
    const qtd = parseInt(document.getElementById(`qtd-${id}`).value) || 1;
    const desc = parseFloat(inputDesc.value) || 0;
    const maxDesc = parseFloat(inputDesc.max) || 0;

    if (desc > maxDesc) {
        alert(`O desconto máximo permitido para este produto é de ${maxDesc}%`);
        return;
    }

    try {
        const res = await fetch(`/api/produtos/${id}/vender`, {
            method: 'POST', headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify({ quantidade: qtd, desconto: desc })
        });
        const data = await res.json();
        if(res.ok) { alert('Venda registrada no painel!'); carregarProdutos(); } 
        else alert(data.mensagem);
    } catch (error) { console.error(error); }
}

async function excluirProduto(id) {
    if(confirm("Deletar perfume?")) {
        await fetch(`/api/produtos/${id}`, { method: 'DELETE' });
        carregarProdutos();
    }
}

async function carregarProdutosEdicao() {
    const res = await fetch('/api/produtos');
    produtosGlobais = await res.json();
    const select = document.getElementById('edit-produto-id');
    select.innerHTML = '<option value="">-- Selecione --</option>';
    produtosGlobais.forEach(p => select.innerHTML += `<option value="${p.id}">${p.nome}</option>`);
}

function atualizarCamposEdicao() {
    const id = document.getElementById('edit-produto-id').value;
    if(!id) return;
    
    const p = produtosGlobais.find(item => item.id == id);
    if(p) {
        document.getElementById('edit-custo').value = p.valor_compra;
        document.getElementById('edit-desconto').value = p.desconto_maximo;
        document.getElementById('edit-adicionar-estoque').value = 0;
        document.getElementById('edit-imagem').value = p.imagem || '';
        
        if (p.valor_original && p.valor_original > p.valor_venda) {
            document.getElementById('edit-venda').value = p.valor_original;
            document.getElementById('edit-promocional').value = p.valor_venda;
        } else {
            document.getElementById('edit-venda').value = p.valor_venda;
            document.getElementById('edit-promocional').value = '';
        }

        document.getElementById('edit-img-extra-1').value = '';
        document.getElementById('edit-img-extra-2').value = '';
        document.getElementById('edit-img-extra-3').value = '';
        document.getElementById('edit-img-extra-4').value = '';
        document.getElementById('edit-img-extra-5').value = '';

        if (p.imagens_extras) {
            const extras = p.imagens_extras.split('|').filter(url => url.trim() !== '');
            if(extras[0]) document.getElementById('edit-img-extra-1').value = extras[0];
            if(extras[1]) document.getElementById('edit-img-extra-2').value = extras[1];
            if(extras[2]) document.getElementById('edit-img-extra-3').value = extras[2];
            if(extras[3]) document.getElementById('edit-img-extra-4').value = extras[3];
            if(extras[4]) document.getElementById('edit-img-extra-5').value = extras[4];
        }
    }
}

async function salvarEdicao(e) {
    e.preventDefault();
    const id = document.getElementById('edit-produto-id').value;
    
    const imgsExtras = [
        document.getElementById('edit-img-extra-1').value,
        document.getElementById('edit-img-extra-2').value,
        document.getElementById('edit-img-extra-3').value,
        document.getElementById('edit-img-extra-4').value,
        document.getElementById('edit-img-extra-5').value
    ].filter(v => v.trim() !== '').join('|');

    const precoNormal = parseFloat(document.getElementById('edit-venda').value);
    const precoPromoInput = document.getElementById('edit-promocional').value;

    let vendaFinal = precoNormal;
    let originalFinal = precoNormal;

    if (precoPromoInput && precoPromoInput.trim() !== "") {
        vendaFinal = parseFloat(precoPromoInput);
        originalFinal = precoNormal;
    }

    const dados = {
        custo: document.getElementById('edit-custo').value, 
        venda: vendaFinal,
        original: originalFinal,
        quantidade_adicional: document.getElementById('edit-adicionar-estoque').value, 
        desconto: document.getElementById('edit-desconto').value,
        imagem: document.getElementById('edit-imagem').value,
        imagens_extras: imgsExtras
    };
    
    try {
        const response = await fetch(`/api/produtos/${id}/editar`, { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'}, 
            body: JSON.stringify(dados) 
        });
        
        if (response.ok) {
            alert('Produto atualizado com sucesso!');
            document.getElementById('form-edit-perfume').reset();
            mudarTela('tela-painel');
        } else {
            const erro = await response.json();
            alert('Erro ao atualizar: ' + (erro.mensagem || 'Erro interno no servidor.'));
        }
    } catch (error) {
        console.error(error);
        alert('Falha na conexão com o servidor.');
    }
}

async function carregarMetricas() {
    const filtroDias = document.getElementById('filtro-dias');
    const filtroOrdem = document.getElementById('filtro-ordem');
    const dias = filtroDias ? filtroDias.value : 'todos';
    const ordem = filtroOrdem ? filtroOrdem.value : 'nome_asc';
    
    let url = `/api/metricas?ordem=${ordem}`;
    if (dias !== 'todos') {
        url += `&dias=${dias}`;
    }

    try {
        const res = await fetch(url);
        const dados = await res.json();
        const tbody = document.getElementById('corpo-tabela-metricas');
        tbody.innerHTML = '';
        dados.forEach(m => {
            tbody.innerHTML += `<tr>
                <td><strong>${m.nome}</strong><br><small>Ref: R$ ${m.preco_venda_snapshot.toFixed(2)}</small></td>
                <td>${m.unidades_vendidas} un.</td>
                <td>${m.estoque_restante} un.</td>
                <td>R$ ${m.vendas_brutas.toFixed(2)}</td>
                <td style="color:red;">R$ ${m.total_desconto.toFixed(2)}</td>
                <td style="font-weight:bold;">R$ ${m.faturamento_real.toFixed(2)}</td>
                <td style="color:green; font-weight:bold;">R$ ${m.ganho_estimado.toFixed(2)}</td>
            </tr>`;
        });
    } catch (error) { console.error(error); }
}

async function limparHistoricoVendas() {
    if (confirm("Tem certeza que deseja apagar TODO o histórico de vendas? Esta operação não apagará os produtos, apenas redefinirá os relatórios.")) {
        try {
            const response = await fetch('/api/metricas/limpar', { method: 'POST' });
            const data = await response.json();
            if (response.ok) {
                alert(data.mensagem);
                carregarMetricas();
            } else {
                alert("Erro ao limpar dados do servidor.");
            }
        } catch (error) { console.error(error); alert("Falha ao conectar à API."); }
    }
}

window.onload = () => { carregarProdutos(); atualizarBadge(); };