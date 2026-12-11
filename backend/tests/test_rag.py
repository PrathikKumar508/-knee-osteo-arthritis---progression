from pathlib import Path
from app.schemas import ChatRequest
from app.rag import CATALOG

def test_chat_request_rejects_empty_message():
    try:
        ChatRequest(message='')
    except Exception:
        return
    raise AssertionError('Empty messages must be rejected')

def test_source_catalog_preserves_requested_documents():
    assert set(CATALOG) == {'koa research paper 1.pdf', 'koa research paper 2.pdf', 'koa research paper 3.pdf'}
    assert CATALOG['koa research paper 2.pdf']['year'] == 2024

def test_documents_are_present():
    directory = Path(__file__).parents[1] / 'data' / 'koa_documents'
    assert len(list(directory.glob('*.pdf'))) == 3
