package com.randsafe.repository;

import com.randsafe.domain.ImportBatch;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ImportBatchRepository extends JpaRepository<ImportBatch, UUID> {
    List<ImportBatch> findAllByOrderByImportedAtDesc();
}
