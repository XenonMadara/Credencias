from flask import Flask, render_template, request, jsonify
import sqlite3

app = Flask(__name__)

def get_db_connection():
    conn = sqlite3.connect('perfumes.db')
    conn.row_factory = sqlite3.Row
    return conn

# Função de segurança para evitar erros de vírgula/ponto do frontend
def converter_float(valor):
    if valor is None or str(valor).strip() == "":
        return 0.0
    if isinstance(valor, str):
        return float(valor.replace(',', '.'))
    return float(valor)

def inicializar_banco():
    conn = get_db_connection()
    conn.execute('''
        CREATE TABLE IF NOT EXISTS produtos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            valor_compra REAL NOT NULL,
            valor_venda REAL NOT NULL,
            valor_original REAL,
            quantidade_estoque INTEGER NOT NULL,
            desconto_maximo REAL NOT NULL,
            imagem TEXT,
            ativo INTEGER DEFAULT 1,
            estrelas REAL DEFAULT 5.0,
            imagens_extras TEXT DEFAULT ""
        )
    ''')
    conn.execute('''
        CREATE TABLE IF NOT EXISTS vendas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            produto_id INTEGER NOT NULL,
            nome_produto TEXT NOT NULL,
            quantidade INTEGER NOT NULL,
            valor_custo_total REAL NOT NULL,
            valor_bruto_total REAL NOT NULL,
            valor_real_total REAL NOT NULL,
            data_venda TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.execute('''
        CREATE TABLE IF NOT EXISTS encomendas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            produto_id INTEGER NOT NULL,
            nome_produto TEXT NOT NULL,
            quantidade INTEGER NOT NULL,
            nome_cliente TEXT NOT NULL,
            valor_total REAL NOT NULL,
            data_encomenda TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    try:
        conn.execute('ALTER TABLE produtos ADD COLUMN ativo INTEGER DEFAULT 1')
    except sqlite3.OperationalError: pass
    try:
        conn.execute('ALTER TABLE produtos ADD COLUMN estrelas REAL DEFAULT 5.0')
    except sqlite3.OperationalError: pass
    try:
        conn.execute('ALTER TABLE produtos ADD COLUMN imagens_extras TEXT DEFAULT ""')
    except sqlite3.OperationalError: pass
    try:
        conn.execute('ALTER TABLE produtos ADD COLUMN valor_original REAL')
    except sqlite3.OperationalError: pass
    try:
        conn.execute('ALTER TABLE vendas ADD COLUMN data_venda TEXT DEFAULT CURRENT_TIMESTAMP')
    except sqlite3.OperationalError: pass
        
    conn.commit()
    conn.close()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/produtos', methods=['GET'])
def get_produtos():
    conn = get_db_connection()
    produtos = conn.execute('SELECT * FROM produtos WHERE ativo = 1').fetchall()
    conn.close()
    return jsonify([dict(ix) for ix in produtos])

@app.route('/api/produtos', methods=['POST'])
def add_produto():
    dados = request.json
    
    # Valores blindados contra erros de formatação
    custo = converter_float(dados.get('custo'))
    venda = converter_float(dados.get('venda'))
    desconto = converter_float(dados.get('desconto'))
    estrelas = converter_float(dados.get('estrelas', 5.0))
    imagens_extras = dados.get('imagens_extras', '')
    
    valor_orig = dados.get('original')
    valor_original = converter_float(valor_orig) if valor_orig and str(valor_orig).strip() != "" else venda

    conn = get_db_connection()
    conn.execute('''
        INSERT INTO produtos (nome, valor_compra, valor_venda, valor_original, quantidade_estoque, desconto_maximo, imagem, ativo, estrelas, imagens_extras)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    ''', (
        dados['nome'], custo, venda, valor_original,
        int(dados['estoque']), desconto, dados['imagem'],
        estrelas, imagens_extras
    ))
    conn.commit()
    conn.close()
    return jsonify({"status": "sucesso"}), 201

@app.route('/api/produtos/<int:id>', methods=['DELETE'])
def deletar_produto(id):
    conn = get_db_connection()
    conn.execute('UPDATE produtos SET ativo = 0 WHERE id = ?', (id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "removido"}), 200

@app.route('/api/produtos/<int:id>/vender', methods=['POST'])
def vender_produto(id):
    dados = request.json
    quantidade_venda = int(dados.get('quantidade', 1))
    desconto_aplicado = converter_float(dados.get('desconto', 0))
    
    conn = get_db_connection()
    produto = conn.execute('SELECT * FROM produtos WHERE id = ?', (id,)).fetchone()
    
    if not produto or produto['quantidade_estoque'] < quantidade_venda:
        conn.close()
        return jsonify({"status": "erro", "mensagem": "Estoque insuficiente ou produto não encontrado!"}), 400
        
    valor_custo_total = produto['valor_compra'] * quantidade_venda
    valor_bruto_total = produto['valor_venda'] * quantidade_venda
    valor_real_total = valor_bruto_total - (valor_bruto_total * (desconto_aplicado / 100))

    conn.execute('UPDATE produtos SET quantidade_estoque = quantidade_estoque - ? WHERE id = ?', (quantidade_venda, id))
    conn.execute('''
        INSERT INTO vendas (produto_id, nome_produto, quantidade, valor_custo_total, valor_bruto_total, valor_real_total)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (id, produto['nome'], quantidade_venda, valor_custo_total, valor_bruto_total, valor_real_total))
    
    conn.commit()
    conn.close()
    return jsonify({"status": "venda_realizada"})

@app.route('/api/carrinho/comprar', methods=['POST'])
def comprar_carrinho():
    carrinho = request.json
    conn = get_db_connection()
    
    try:
        for item in carrinho:
            produto_id = item['id']
            quantidade = int(item['quantidade'])
            
            produto = conn.execute('SELECT * FROM produtos WHERE id = ?', (produto_id,)).fetchone()
            if not produto or produto['quantidade_estoque'] < quantidade:
                return jsonify({"status": "erro", "mensagem": f"Estoque insuficiente para {item['nome']}"}), 400
            
            valor_custo_total = produto['valor_compra'] * quantidade
            valor_bruto_total = produto['valor_venda'] * quantidade
            valor_real_total = valor_bruto_total
            
            conn.execute('UPDATE produtos SET quantidade_estoque = quantidade_estoque - ? WHERE id = ?', (quantidade, produto_id))
            conn.execute('''
                INSERT INTO vendas (produto_id, nome_produto, quantidade, valor_custo_total, valor_bruto_total, valor_real_total)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (produto_id, produto['nome'], quantidade, valor_custo_total, valor_bruto_total, valor_real_total))
            
        conn.commit()
    except Exception as e:
        conn.rollback()
        return jsonify({"status": "erro", "mensagem": str(e)}), 500
    finally:
        conn.close()
        
    return jsonify({"status": "sucesso"})

@app.route('/api/produtos/<int:id>/editar', methods=['POST'])
def editar_produto(id):
    dados = request.json
    conn = get_db_connection()
    
    produto = conn.execute('SELECT * FROM produtos WHERE id = ?', (id,)).fetchone()
    if not produto:
        conn.close()
        return jsonify({"status": "erro", "mensagem": "Produto não encontrado!"}), 400
    
    estoque_atualizado = produto['quantidade_estoque'] + int(dados.get('quantidade_adicional', 0))
    imagem = dados.get('imagem', produto['imagem'])
    imagens_extras = dados.get('imagens_extras', produto['imagens_extras'])
    
    # Aplicando a mesma blindagem na edição
    custo = converter_float(dados.get('custo'))
    venda = converter_float(dados.get('venda'))
    desconto = converter_float(dados.get('desconto'))
    
    valor_orig = dados.get('original')
    valor_original = converter_float(valor_orig) if valor_orig and str(valor_orig).strip() != "" else venda
    
    conn.execute('''
        UPDATE produtos 
        SET valor_compra = ?, valor_venda = ?, valor_original = ?, quantidade_estoque = ?, desconto_maximo = ?,
            imagem = ?, imagens_extras = ?
        WHERE id = ?
    ''', (custo, venda, valor_original, estoque_atualizado, desconto, imagem, imagens_extras, id))
    
    conn.commit()
    conn.close()
    return jsonify({"status": "sucesso"})

@app.route('/api/encomendas', methods=['GET', 'POST'])
def gerenciar_encomendas():
    conn = get_db_connection()
    if request.method == 'POST':
        dados = request.json
        produto = conn.execute('SELECT * FROM produtos WHERE id = ?', (dados['produto_id'],)).fetchone()
        if not produto:
            conn.close()
            return jsonify({"status": "erro", "mensagem": "Produto inválido"}), 400
            
        quantidade = int(dados['quantidade'])
        valor_total = produto['valor_venda'] * quantidade
        
        conn.execute('''
            INSERT INTO encomendas (produto_id, nome_produto, quantidade, nome_cliente, valor_total)
            VALUES (?, ?, ?, ?, ?)
        ''', (dados['produto_id'], produto['nome'], quantidade, dados['nome_cliente'], valor_total))
        conn.commit()
        conn.close()
        return jsonify({"status": "sucesso"}), 201
    else:
        encomendas = conn.execute('SELECT * FROM encomendas ORDER BY data_encomenda DESC').fetchall()
        conn.close()
        return jsonify([dict(e) for e in encomendas])

@app.route('/api/encomendas/<int:id>/efetivar', methods=['POST'])
def efetivar_encomenda(id):
    conn = get_db_connection()
    encomenda = conn.execute('SELECT * FROM encomendas WHERE id = ?', (id,)).fetchone()
    if not encomenda:
        conn.close()
        return jsonify({"status": "erro", "mensagem": "Encomenda não encontrada"}), 400
        
    produto = conn.execute('SELECT * FROM produtos WHERE id = ?', (encomenda['produto_id'],)).fetchone()
    if not produto or produto['quantidade_estoque'] < encomenda['quantidade']:
        conn.close()
        return jsonify({"status": "erro", "mensagem": "Estoque insuficiente para efetivar esta encomenda!"}), 400
        
    valor_custo_total = produto['valor_compra'] * encomenda['quantidade']
    valor_bruto_total = encomenda['valor_total']
    valor_real_total = encomenda['valor_total']

    conn.execute('UPDATE produtos SET quantidade_estoque = quantidade_estoque - ? WHERE id = ?', (encomenda['quantidade'], produto['id']))
    conn.execute('''
        INSERT INTO vendas (produto_id, nome_produto, quantidade, valor_custo_total, valor_bruto_total, valor_real_total)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (produto['id'], produto['nome'], encomenda['quantidade'], valor_custo_total, valor_bruto_total, valor_real_total))
    
    conn.execute('DELETE FROM encomendas WHERE id = ?', (id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "sucesso"})

@app.route('/api/encomendas/<int:id>', methods=['DELETE'])
def deletar_encomenda(id):
    conn = get_db_connection()
    conn.execute('DELETE FROM encomendas WHERE id = ?', (id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "removido"})

@app.route('/api/metricas', methods=['GET'])
def get_metricas():
    dias = request.args.get('dias', type=int)
    ordem = request.args.get('ordem', default='nome_asc')
    
    filtro_data = ""
    if dias:
        filtro_data = f"AND v.data_venda >= DATETIME('now', '-{dias} days')"

    conn = get_db_connection()
    query = f'''
        SELECT p.id as produto_id, p.nome as nome, p.quantidade_estoque as estoque_restante,
            p.valor_venda as preco_venda_snapshot, COALESCE(SUM(v.quantidade), 0) as unidades_vendidas,
            ROUND(COALESCE(SUM(v.valor_bruto_total), 0), 2) as vendas_brutas,
            ROUND(COALESCE(SUM(v.valor_bruto_total - v.valor_real_total), 0), 2) as total_desconto,
            ROUND(COALESCE(SUM(v.valor_real_total), 0), 2) as faturamento_real,
            ROUND(COALESCE(SUM(v.valor_real_total - v.valor_custo_total), 0), 2) as ganho_estimado
        FROM produtos p LEFT JOIN vendas v ON p.id = v.produto_id {filtro_data}
        WHERE p.ativo = 1 OR v.produto_id IS NOT NULL 
        GROUP BY p.id
    '''
    linhas = conn.execute(query).fetchall()
    conn.close()
    
    dados_metricas = [dict(ix) for ix in linhas]
    
    if ordem == 'nome_desc':
        dados_metricas.sort(key=lambda x: x['nome'].lower(), reverse=True)
    elif ordem == 'faturamento_desc':
        dados_metricas.sort(key=lambda x: x['faturamento_real'], reverse=True)
    elif ordem == 'lucro_desc':
        dados_metricas.sort(key=lambda x: x['ganho_estimado'], reverse=True)
    else:
        dados_metricas.sort(key=lambda x: x['nome'].lower(), reverse=False)
        
    return jsonify(dados_metricas)

@app.route('/api/metricas/limpar', methods=['POST'])
def limpar_metricas():
    conn = get_db_connection()
    conn.execute('DELETE FROM vendas')
    conn.commit()
    conn.close()
    return jsonify({"status": "sucesso", "mensagem": "Histórico de vendas limpo com sucesso!"}), 200

if __name__ == '__main__':
    inicializar_banco()
    app.run(debug=True, port=5000)