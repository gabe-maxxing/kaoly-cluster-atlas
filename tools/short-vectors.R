# Run from the repository root with Rscript --vanilla tools/short-vectors.R.
# Input is the original sparse packet of signed RGB differences. Output is
# the numerical model for the short renderer as JSON on stdout. Base R only.
read_signals <- function(path) {
  f <- file(path, "rb")
  on.exit(close(f))
  words <- function(n, signed=FALSE) {
    x <- readBin(f, integer(), n, size=2, signed=signed, endian="little")
    stopifnot(length(x) == n)
    x
  }
  n <- words(1)
  stopifnot(n >= 3)
  matrices <- lapply(1:2, function(scale) {
    width <- words(1)
    x <- matrix(0, n, width)
    for (i in seq_len(n)) {
      count <- words(1)
      if (count == 0) next
      pairs <- matrix(words(2 * count, signed=TRUE), nrow=2)
      columns <- pairs[1, ] + 1L
      stopifnot(all(columns >= 1L & columns <= width), !anyDuplicated(columns))
      x[i, columns] <- pairs[2, ]
    }
    x
  })
  stopifnot(length(readBin(f, "raw", 1)) == 0)
  matrices
}

scaled_distances <- function(x) {
  # ||x_i - x_j||² = <x_i,x_i> + <x_j,x_j> - 2<x_i,x_j>.
  gram <- tcrossprod(x)
  squared <- outer(diag(gram), diag(gram), "+") - 2 * gram
  d <- sqrt(pmax(squared, 0))
  positive <- d[upper.tri(d) & d > 0]
  if (length(positive)) d / median(positive) else d
}
signals <- read_signals("web/data/signals.bin")
d <- Reduce("+", lapply(signals, scaled_distances)) / length(signals)
# Count a unique vector once when fitting. Assign every export afterwards.
unique_ids <- which(!duplicated(do.call(cbind, signals)))
du <- d[unique_ids, unique_ids]
triples <- combn(unique_ids, 3L)
cost <- apply(triples, 2, function(t) {
  sum(pmin(d[unique_ids,t[1]], d[unique_ids,t[2]], d[unique_ids,t[3]]))
})
centers <- triples[,which.min(cost)]
labels <- max.col(-d[,centers], ties.method="first")
counts <- tabulate(labels, nbins=3L)

# Classical MDS: double-center the squared distances, then take the
# leading positive eigenpairs. Fix axis signs to match projection.json.
h <- diag(nrow(du)) - 1/nrow(du)
e <- eigen(-0.5 * h %*% (du^2) %*% h, symmetric=TRUE)
stopifnot(all(e$values[1:3] > 0))
xyz <- sweep(e$vectors[,1:3,drop=FALSE], 2, sqrt(e$values[1:3]), "*")
for (j in 1:3) if (xyz[which.max(abs(xyz[,j])),j] < 0) xyz[,j] <- -xyz[,j]
xy <- xyz[,1:2,drop=FALSE]
d2 <- as.matrix(dist(xy))
relative_error_2d <- sqrt(sum((d2-du)^2)/sum(du^2))

# Density of distinct designs in the displayed MDS plane, with one vote per
# distinct signal. A local-neighbour bandwidth resolves the crowded center.
neighbours <- d2
diag(neighbours) <- Inf
bandwidth <- median(apply(neighbours, 1, function(row) sort(row)[3]))
stopifnot(is.finite(bandwidth), bandwidth > 0)
grid_axis <- function(v) seq(min(v)-3*bandwidth, max(v)+3*bandwidth, length.out=201)
gx <- grid_axis(xy[,1])
gy <- grid_axis(xy[,2])
density_grid <- matrix(0, length(gx), length(gy))
for (i in seq_len(nrow(xy))) {
  density_grid <- density_grid + outer(dnorm(gx, xy[i,1], bandwidth), dnorm(gy, xy[i,2], bandwidth))
}
isolines <- contourLines(gx, gy, density_grid / max(density_grid), levels=c(.10,.25,.50,.75,.9))

# This schema contains only finite numerical arrays with fixed field names.
array_json <- function(x) {
  stopifnot(all(is.finite(x)))
  paste0("[", paste(sprintf("%.17g", x), collapse=","), "]")
}
matrix_json <- function(m) paste0("[", paste(apply(m,1,array_json),collapse=","), "]")
contours_json <- paste0("[", paste(vapply(isolines, function(line) {
  sprintf('{"level":%.4f,"points":%s}',line$level,matrix_json(cbind(line$x,line$y)))
}, character(1)), collapse=","), "]")
cat(sprintf(paste0('{"n":%d,"unique":%s,"D":%s,"xyz":%s,',
  '"centers":%s,"labels":%s,"counts":%s,"objective":%.17g,',
  '"triples":%d,"relativeError2D":%.17g,"contours":%s}'),
  nrow(d), array_json(unique_ids-1L), matrix_json(d), matrix_json(xyz),
  array_json(centers-1L), array_json(labels-1L), array_json(counts),
  min(cost), ncol(triples), relative_error_2d, contours_json))
