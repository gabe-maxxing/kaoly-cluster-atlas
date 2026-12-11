# Classical MDS with an explicit Jacobi eigensolver. Base R only.
# Reads the distances computed by Rust; zero-distance controls are removed first.
d <- as.matrix(read.csv("work/unique.csv",header=FALSE))
n <- nrow(d); h <- diag(n)-matrix(1/n,n,n)
gram <- -0.5 * (h %*% (d*d) %*% h)
a <- gram; v <- diag(n)
for (step in 1:(100*n*n)) {
  abs.upper <- abs(a); abs.upper[lower.tri(abs.upper,diag=TRUE)] <- 0
  ij <- arrayInd(which.max(abs.upper),dim(a)); i <- ij[1]; j <- ij[2]
  if (abs(a[i,j]) < 1e-11) break
  angle <- 0.5*atan2(2*a[i,j],a[j,j]-a[i,i]); c <- cos(angle); s <- sin(angle)
  rotate <- function(x) cbind(c*x[,1]-s*x[,2],s*x[,1]+c*x[,2])
  a[,c(i,j)] <- rotate(a[,c(i,j)])
  a[c(i,j),] <- t(rotate(t(a[c(i,j),])))
  v[,c(i,j)] <- rotate(v[,c(i,j)])
}
ord <- order(diag(a),decreasing=TRUE)[1:3]
lambda <- diag(a)[ord]; stopifnot(all(lambda>0))
residual <- max(abs(gram %*% v[,ord]-sweep(v[,ord],2,lambda,"*")))
stopifnot(residual < 1e-7)
xyz <- sweep(v[,ord],2,sqrt(lambda),"*")
for(j in 1:3) if(xyz[which.max(abs(xyz[,j])),j]<0) xyz[,j] <- -xyz[,j]
write.table(xyz,"work/xyz.csv",row.names=FALSE,col.names=FALSE,sep=",")
cat(sprintf("MDS: %d Jacobi rotations; max eigen residual %.3g\n",step-1,residual))
