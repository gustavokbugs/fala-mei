import os
import sqlite3


DB_NAME = "fala_mei.db"


def get_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS transacoes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tipo TEXT NOT NULL,
          valor REAL NOT NULL,
          descricao TEXT,
          categoria TEXT,
          data_registro DATETIME DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    seed_enabled = os.getenv("DEMO_SEED_ON_START", "0") == "1"

    if seed_enabled:
        cursor.execute("SELECT COUNT(*) AS total FROM transacoes")
        total = cursor.fetchone()["total"]

        if total == 0:
            cursor.executemany(
                """
                INSERT INTO transacoes (tipo, valor, descricao, categoria, data_registro)
                VALUES (?, ?, ?, ?, datetime('now', ?))
                """,
                [
                    ("receita", 350.00, "Corte de cabelo", "serviço", "-5 day"),
                    ("despesa", 90.00, "Compra de material", "material", "-4 day"),
                    ("receita", 220.00, "Venda de produto", "produto", "-3 day"),
                    ("despesa", 45.00, "Transporte para cliente", "transporte", "-2 day"),
                    ("receita", 180.00, "Serviço avulso", "serviço", "-1 day"),
                ],
            )

    conn.commit()
    conn.close()


def insert_transacao(tipo, valor, descricao, categoria):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        INSERT INTO transacoes (tipo, valor, descricao, categoria)
        VALUES (?, ?, ?, ?)
        """,
        (tipo, valor, descricao, categoria),
    )

    conn.commit()
    transacao_id = cursor.lastrowid
    conn.close()
    return transacao_id


def get_transacoes(limit=50):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, tipo, valor, descricao, categoria, data_registro
        FROM transacoes
        ORDER BY data_registro DESC
        LIMIT ?
        """,
        (limit,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r["id"],
            "tipo": r["tipo"],
            "valor": float(r["valor"]),
            "descricao": r["descricao"] or "",
            "categoria": r["categoria"] or "",
            "quando": r["data_registro"],
        }
        for r in rows
    ]


def delete_transacao(transacao_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM transacoes WHERE id = ?", (transacao_id,))
    conn.commit()
    deleted = cursor.rowcount
    conn.close()
    return deleted > 0


def get_dashboard_data(teto_mei_anual, das_percentual, reserva_percentual):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT
            COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor ELSE 0 END), 0) AS total_receitas,
            COALESCE(SUM(CASE WHEN tipo = 'despesa' THEN valor ELSE 0 END), 0) AS total_despesas
        FROM transacoes
        WHERE strftime('%Y-%m', data_registro) = strftime('%Y-%m', 'now', 'localtime')
        """
    )
    month_data = cursor.fetchone()

    total_receitas = float(month_data["total_receitas"])
    total_despesas = float(month_data["total_despesas"])
    lucro_real = total_receitas - total_despesas

    cursor.execute(
        """
        SELECT COALESCE(SUM(valor), 0) AS receitas_ano
        FROM transacoes
        WHERE tipo = 'receita'
          AND strftime('%Y', data_registro) = strftime('%Y', 'now', 'localtime')
        """
    )
    receitas_ano = float(cursor.fetchone()["receitas_ano"])

    teto_mei_percentual = (receitas_ano / teto_mei_anual * 100) if teto_mei_anual > 0 else 0.0

    das_acumulado = total_receitas * das_percentual
    reserva_acumulada = total_receitas * reserva_percentual
    disponivel_acumulado = total_receitas - das_acumulado - reserva_acumulada

    conn.close()

    return {
        "total_receitas": round(total_receitas, 2),
        "total_despesas": round(total_despesas, 2),
        "lucro_real": round(lucro_real, 2),
        "receitas_ano": round(receitas_ano, 2),
        "teto_mei_percentual": round(teto_mei_percentual, 2),
        "das_acumulado": round(das_acumulado, 2),
        "reserva_acumulada": round(reserva_acumulada, 2),
        "disponivel_acumulado": round(disponivel_acumulado, 2),
    }
