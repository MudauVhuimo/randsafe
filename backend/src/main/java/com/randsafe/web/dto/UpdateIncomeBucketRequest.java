package com.randsafe.web.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateIncomeBucketRequest(@NotBlank String bucket) {}
