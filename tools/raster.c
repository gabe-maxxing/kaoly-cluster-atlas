/* One process handles a batch. Keep each chapter's static geometry rasterized
 * in memory and paint its moving marks onto a reusable output surface. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <cairo.h>
#include <librsvg/rsvg.h>

static void draw_svg(cairo_t *cr, const char *path) {
    GError *error = NULL;
    RsvgHandle *svg = rsvg_handle_new_from_file(path, &error);
    const RsvgRectangle viewport = {0, 0, 800, 800};
    if (!svg || !rsvg_handle_render_document(svg, cr, &viewport, &error)) {
        fprintf(stderr, "%s: %s\n", path, error ? error->message : "SVG failure");
        exit(EXIT_FAILURE);
    }
    g_object_unref(svg);
}
int main(void) {
    cairo_surface_t *backgrounds[4] = {NULL};
    cairo_surface_t *out = cairo_image_surface_create(CAIRO_FORMAT_RGB24, 800, 800);
    cairo_t *cr = cairo_create(out);
    char *line = NULL;
    size_t capacity = 0;
    while (getline(&line, &capacity, stdin) > 0) {
        char *chapter = strtok(line, "\t"), *base = strtok(NULL, "\t");
        char *overlay = strtok(NULL, "\t"), *target = strtok(NULL, "\n");
        if (!chapter || !base || !overlay || !target) return 2;
        int k = atoi(chapter);
        if (k < 0 || k > 3) return 2;
        if (!backgrounds[k]) {
            backgrounds[k] = cairo_image_surface_create(CAIRO_FORMAT_RGB24, 800, 800);
            cairo_t *layer = cairo_create(backgrounds[k]);
            draw_svg(layer, base);
            cairo_destroy(layer);
        }
        cairo_set_source_surface(cr, backgrounds[k], 0, 0);
        cairo_paint(cr);
        draw_svg(cr, overlay);
        cairo_status_t status = cairo_surface_write_to_png(out, target);
        if (status != CAIRO_STATUS_SUCCESS || cairo_status(cr) != CAIRO_STATUS_SUCCESS) return 3;
    }
    for (int i=0; i<4; i++) if (backgrounds[i]) cairo_surface_destroy(backgrounds[i]);
    cairo_destroy(cr);
    cairo_surface_destroy(out);
    free(line);
    return 0;
}
