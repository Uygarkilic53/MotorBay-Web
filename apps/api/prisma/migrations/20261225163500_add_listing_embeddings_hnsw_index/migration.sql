-- Add HNSW cosine similarity index on listing_embeddings.embedding for pgvector semantic search
CREATE INDEX IF NOT EXISTS "listing_embeddings_embedding_hnsw_idx"
  ON "listing_embeddings"
  USING hnsw ("embedding" vector_cosine_ops);
